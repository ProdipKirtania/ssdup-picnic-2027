/**
 * Phase A: Pre-Migration Backup, Conflict Audit, Unified 500-Ticket Reconciliation & Rollback Utility
 *
 * Usage:
 *   node scripts/backup-and-reconcile.mjs
 *   node scripts/backup-and-reconcile.mjs --rollback .data/backups/pre-500-migration-xxx.json
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "mock-db.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const EVENT_ID = "00000000-0000-4000-8000-202702050001";

function hashToken(raw) {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function formatTicketCode(seq) {
  return `SSDUP-${String(seq).padStart(4, "0")}`;
}

function verifyJsonBackup(backupPath) {
  const parsed = JSON.parse(fs.readFileSync(backupPath, "utf8"));
  if (!Array.isArray(parsed.families) || !Array.isArray(parsed.participants)) {
    throw new Error(`Invalid backup structure: ${backupPath}`);
  }
  return parsed;
}

export function reconcileStateObject(state) {
  const activeRegs = new Map(
    (state.registrations || [])
      .filter(
        (r) =>
          r.registration_status !== "REJECTED" &&
          r.registration_status !== "VOID"
      )
      .map((r) => [r.id, r])
  );

  const activeParticipants = (state.participants || []).filter((p) =>
    activeRegs.has(p.registration_id)
  );

  if (activeParticipants.length > 500) {
    throw new Error(
      `INVENTORY_CAP_EXCEEDED: ${activeParticipants.length} active participants exceed 500 ticket cap`
    );
  }

  const now = new Date().toISOString();
  state.ticketInventory = Array.isArray(state.ticketInventory)
    ? state.ticketInventory
    : [];
  state.ticketLifecycleLogs = Array.isArray(state.ticketLifecycleLogs)
    ? state.ticketLifecycleLogs
    : [];

  const bySeq = new Map(state.ticketInventory.map((r) => [r.ticket_seq, r]));
  for (let seq = 1; seq <= 500; seq++) {
    if (!bySeq.has(seq)) {
      const code = formatTicketCode(seq);
      const row = {
        id: crypto.randomUUID(),
        event_id: EVENT_ID,
        ticket_seq: seq,
        ticket_code: code,
        inventory_status: "AVAILABLE",
        sales_channel: null,
        registration_id: null,
        participant_id: null,
        reserved_at: null,
        reserved_until: null,
        sold_at: null,
        cancelled_at: null,
        cancel_reason: "",
        qr_token_hash: hashToken(
          `SSDUP27-${code}-${crypto.randomBytes(12).toString("hex")}`
        ),
        qr_key_version: 1,
        print_count: 0,
        last_printed_at: null,
        legacy_serial: null,
        created_at: now,
        updated_at: now,
      };
      state.ticketInventory.push(row);
      bySeq.set(seq, row);
    }
  }
  state.ticketInventory.sort((a, b) => a.ticket_seq - b.ticket_seq);

  const assignedParticipants = new Set(
    state.ticketInventory.filter((t) => t.participant_id).map((t) => t.participant_id)
  );
  const activeQrByPart = new Map(
    (state.qrTokens || [])
      .filter((q) => q.status === "ACTIVE")
      .map((q) => [q.participant_id, q])
  );

  const assignSlot = (p, reg, slot, reason) => {
    const isSold =
      reg.registration_status === "CONFIRMED" ||
      reg.payment_status === "PAID" ||
      reg.payment_status === "FREE";
    const status = isSold ? "SOLD" : "RESERVED";
    const qr = activeQrByPart.get(p.id);

    slot.inventory_status = status;
    slot.sales_channel = reg.channel;
    slot.registration_id = reg.id;
    slot.participant_id = p.id;
    slot.reserved_at = isSold ? null : p.created_at;
    slot.reserved_until = isSold
      ? null
      : new Date(Date.now() + 15 * 60_000).toISOString();
    slot.sold_at = isSold ? p.created_at : null;
    if (qr?.token_hash) slot.qr_token_hash = qr.token_hash;
    slot.legacy_serial = p.ticket_serial;
    slot.updated_at = now;

    p.ticket_code = slot.ticket_code;
    p.legacy_ticket_serial = p.ticket_serial;
    assignedParticipants.add(p.id);

    state.ticketLifecycleLogs.unshift({
      id: crypto.randomUUID(),
      event_id: EVENT_ID,
      ticket_id: slot.id,
      ticket_code: slot.ticket_code,
      previous_status: "AVAILABLE",
      new_status: status,
      actor_type: "MIGRATION",
      actor_id: null,
      actor_name: "backup-and-reconcile",
      reason,
      metadata: {
        participant_id: p.id,
        legacy_serial: p.ticket_serial,
        registration_id: reg.id,
      },
      created_at: now,
    });
  };

  // Pass 1: 1..500 exact serial preservation
  for (const p of activeParticipants) {
    if (assignedParticipants.has(p.id)) continue;
    if (p.ticket_serial >= 1 && p.ticket_serial <= 500) {
      const slot = bySeq.get(p.ticket_serial);
      const reg = activeRegs.get(p.registration_id);
      if (slot && slot.inventory_status === "AVAILABLE" && reg) {
        assignSlot(p, reg, slot, "Legacy 1..500 serial mapped 1:1");
      }
    }
  }

  // Pass 2: Reconcile >500 serials (e.g. 501, 502) into lowest available slots
  const reconciledAbove500 = [];
  for (const p of activeParticipants) {
    if (assignedParticipants.has(p.id)) continue;
    const slot = state.ticketInventory.find((t) => t.inventory_status === "AVAILABLE");
    if (!slot) throw new Error("INVENTORY_CAP_EXCEEDED");
    const reg = activeRegs.get(p.registration_id);
    assignSlot(
      p,
      reg,
      slot,
      `Legacy #${p.ticket_serial} reconciled into ${slot.ticket_code}`
    );
    reconciledAbove500.push({
      participant_id: p.id,
      name: p.name,
      legacy_serial: p.ticket_serial,
      assigned_ticket_code: slot.ticket_code,
    });
  }

  return {
    total_inventory_rows: state.ticketInventory.length,
    available_count: state.ticketInventory.filter((t) => t.inventory_status === "AVAILABLE").length,
    reserved_count: state.ticketInventory.filter((t) => t.inventory_status === "RESERVED").length,
    sold_count: state.ticketInventory.filter((t) => t.inventory_status === "SOLD").length,
    cancelled_count: state.ticketInventory.filter((t) => t.inventory_status === "CANCELLED").length,
    preserved_participants: activeParticipants.length,
    reconciled_above_500: reconciledAbove500,
    legacy_voided_serials: state.voidedSerials || [],
  };
}

function runCli() {
  const rollbackIdx = process.argv.indexOf("--rollback");
  if (rollbackIdx !== -1) {
    const backupArg = process.argv[rollbackIdx + 1];
    if (!backupArg) throw new Error("Provide backup file path after --rollback");
    const absBackup = path.isAbsolute(backupArg)
      ? backupArg
      : path.join(process.cwd(), backupArg);
    verifyJsonBackup(absBackup);
    fs.copyFileSync(absBackup, DB_FILE);
    console.log(JSON.stringify({ status: "ROLLED_BACK", restored_from: absBackup }, null, 2));
    return;
  }

  if (!fs.existsSync(DB_FILE)) {
    throw new Error(`Database file not found: ${DB_FILE}`);
  }

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const preState = verifyJsonBackup(DB_FILE);

  const preChecksum = {
    participants: preState.participants.length,
    total_amount_sum: (preState.registrations || []).reduce((s, r) => s + (r.total_amount || 0), 0),
    paid_amount_sum: (preState.registrations || []).reduce((s, r) => s + (r.paid_amount || 0), 0),
    due_amount_sum: (preState.registrations || []).reduce((s, r) => s + (r.due_amount || 0), 0),
  };

  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(BACKUP_DIR, `pre-500-migration-${ts}.json`);
  fs.copyFileSync(DB_FILE, backupPath);
  verifyJsonBackup(backupPath);

  const report = reconcileStateObject(preState);

  const postChecksum = {
    participants: preState.participants.length,
    total_amount_sum: (preState.registrations || []).reduce((s, r) => s + (r.total_amount || 0), 0),
    paid_amount_sum: (preState.registrations || []).reduce((s, r) => s + (r.paid_amount || 0), 0),
    due_amount_sum: (preState.registrations || []).reduce((s, r) => s + (r.due_amount || 0), 0),
  };

  if (JSON.stringify(preChecksum) !== JSON.stringify(postChecksum)) {
    throw new Error("Financial/participant checksum mismatch after reconciliation!");
  }

  fs.writeFileSync(DB_FILE, JSON.stringify(preState, null, 2), "utf8");

  console.log(
    JSON.stringify(
      {
        status: "RECONCILED",
        backup_path: backupPath,
        pre_checksum: preChecksum,
        post_checksum: postChecksum,
        report,
      },
      null,
      2
    )
  );
}

if (process.argv[1]?.endsWith("backup-and-reconcile.mjs")) {
  runCli();
}
