const express = require("express");
const router = express.Router();
const pool = require("../../db");

router.post("/", async (req, res) => {
  try {
    const {
      managerId, id: bodyId, first_name, last_name, period,
      performance, previousTier, statutory, status, createdBy, scopeLabel
    } = req.body;

    if (!managerId || !first_name || !last_name || !period || !status) {
      return res.status(400).json({ success: false, error: "Missing required fields" });
    }

    const mgrId = managerId || bodyId;

    const [existing] = await pool.query(
      "SELECT * FROM remuneration_statements WHERE manager_id = ? AND period = ?",
      [mgrId, period]
    );

    const performanceJson = performance ? JSON.stringify(performance) : null;
    const statutoryJson = statutory ? JSON.stringify(statutory) : null;
    const payloadJson = JSON.stringify(req.body);

    if (existing.length > 0) {
      const row = existing[0];
      const keepStatus = ["approved", "finalised"].includes(row.status) ? row.status : (status || row.status);
      await pool.query(
        `UPDATE remuneration_statements SET
          first_name=?, last_name=?, performance=?, previous_tier=?, statutory=?,
          status=?, created_by=COALESCE(?, created_by), scope_label=COALESCE(?, scope_label),
          payload=?, updated_at=NOW() WHERE id=?`,
        [first_name, last_name, performanceJson, previousTier ?? null, statutoryJson,
         keepStatus, createdBy || null, scopeLabel || null, payloadJson, row.id]
      );
      const [rows] = await pool.query("SELECT * FROM remuneration_statements WHERE id = ?", [row.id]);
      return res.json(rows[0]);
    }

    const [result] = await pool.query(
      `INSERT INTO remuneration_statements
       (manager_id, first_name, last_name, period, performance, previous_tier, statutory, status, created_by, scope_label, payload, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())`,
      [mgrId, first_name, last_name, period, performanceJson, previousTier ?? null, statutoryJson, status, createdBy || null, scopeLabel || null, payloadJson]
    );
    const [rows] = await pool.query("SELECT * FROM remuneration_statements WHERE id = ?", [result.insertId]);
    res.status(200).json(rows[0]);
  } catch (error) {
    console.error("Error saving statement:", error);
    res.status(500).json({ success: false, error: "Failed to save statement", message: error.message });
  }
});

router.get("/", async (req, res) => {
  try {
    const { period, status } = req.query;
    let sql = "SELECT * FROM remuneration_statements WHERE 1=1";
    const params = [];
    if (period) { sql += " AND period = ?"; params.push(period); }
    if (status) { sql += " AND status = ?"; params.push(status); }
    sql += " ORDER BY created_at DESC";
    const [rows] = await pool.query(sql, params);

    const counts = { total: rows.length, pendingApproval: 0, approved: 0, rejected: 0, finalised: 0 };
    rows.forEach(r => {
      if (r.status === "pending_approval") counts.pendingApproval++;
      else if (r.status === "approved") counts.approved++;
      else if (r.status === "rejected") counts.rejected++;
      else if (r.status === "finalised") counts.finalised++;
    });

    res.json({ statements: rows, counts });
  } catch (error) {
    console.error("Error listing statements:", error);
    res.status(500).json({ success: false, error: "Failed to list statements", message: error.message });
  }
});

module.exports = router;
