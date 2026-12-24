const express = require("express");
const router = express.Router();
const pool = require("../../db");

function shape(row) {
  let performance = null;
  try { performance = row.performance ? JSON.parse(row.performance) : null; } catch (e) {}
  return {
    id: row.id,
    status: row.status,
    managerName: `${row.first_name} ${row.last_name}`.trim(),
    roleName: row.role_name || null,
    scopeLabel: row.scope_label || null,
    period: row.period,
    qualification: {
      tier: row.tier,
      label: row.tier != null ? `Tier ${row.tier}` : null,
      reason: row.judgement || null,
      achievementPct: performance && performance.value ? null : null,
      status: row.status
    },
    grossPay: row.gross_pay != null ? Number(row.gross_pay) : null,
    netCashPay: row.net_cash_pay != null ? Number(row.net_cash_pay) : null,
    totalCompanyCost: row.total_company_cost != null ? Number(row.total_company_cost) : null,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    approvedBy: row.approved_by || null,
    approvedAt: row.approved_at || null,
    rejectionReason: row.rejection_reason || null
  };
}

router.post("/", async (req, res) => {
  try {
    const {
      id, managerId, first_name, last_name, period,
      measuredRevenue, tier, grossPay, netCashPay, totalCompanyCost, judgement,
      performance, previousTier, statutory, status, createdBy, scopeLabel, roleName
    } = req.body;

    if (!managerId || !first_name || !last_name || !period || !status) {
      return res.status(400).json({ success: false, error: "Missing required fields" });
    }
    const mgrId = managerId || id;

    const [existing] = await pool.query(
      "SELECT * FROM remuneration_statements WHERE manager_id = ? AND period = ?",
      [mgrId, period]
    );

    const performanceJson = performance ? JSON.stringify(performance) : null;
    const statutoryJson = statutory ? JSON.stringify(statutory) : null;

    if (existing.length > 0) {
      const row = existing[0];
      const keepStatus = ["approved", "finalised"].includes(row.status) ? row.status : (status || row.status);
      await pool.query(
        `UPDATE remuneration_statements SET
          first_name=?, last_name=?, role_name=?, scope_label=?, measured_revenue=?, tier=?, gross_pay=?, net_cash_pay=?, total_company_cost=?, judgement=?,
          performance=?, previous_tier=?, statutory=?, status=?, created_by=COALESCE(?, created_by), updated_at=NOW() WHERE id=?`,
        [first_name, last_name, roleName || row.role_name, scopeLabel || row.scope_label,
         measuredRevenue ?? null, tier ?? null, grossPay ?? null, netCashPay ?? null, totalCompanyCost ?? null, judgement || null,
         performanceJson, previousTier ?? null, statutoryJson, keepStatus, createdBy || null, row.id]
      );
      const [rows] = await pool.query("SELECT * FROM remuneration_statements WHERE id = ?", [row.id]);
      return res.json(shape(rows[0]));
    }

    const [result] = await pool.query(
      `INSERT INTO remuneration_statements
       (manager_id, first_name, last_name, role_name, scope_label, period, measured_revenue, tier, gross_pay, net_cash_pay, total_company_cost, judgement, performance, previous_tier, statutory, status, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())`,
      [mgrId, first_name, last_name, roleName || null, scopeLabel || null, period,
       measuredRevenue ?? null, tier ?? null, grossPay ?? null, netCashPay ?? null, totalCompanyCost ?? null, judgement || null,
       performanceJson, previousTier ?? null, statutoryJson, status, createdBy || null]
    );
    const [rows] = await pool.query("SELECT * FROM remuneration_statements WHERE id = ?", [result.insertId]);
    res.status(200).json(shape(rows[0]));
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

    res.json({ statements: rows.map(shape), counts });
  } catch (error) {
    console.error("Error listing statements:", error);
    res.status(500).json({ success: false, error: "Failed to list statements", message: error.message });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { status, actor, reason } = req.body;

    const [rows] = await pool.query("SELECT * FROM remuneration_statements WHERE id = ?", [id]);
    if (!rows.length) {
      return res.status(404).json({ success: false, error: "Statement not found" });
    }

    const validStatuses = ["draft", "pending_approval", "approved", "rejected", "finalised"];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: "Invalid status" });
    }

    if (status === "rejected" && !reason) {
      return res.status(400).json({ success: false, error: "Reason required when rejecting" });
    }

    const update = { status };
    const params = [status];
    if (status === "approved") {
      update.approved_by = actor || null;
      update.approved_at = "NOW()";
    } else if (status === "rejected") {
      update.rejection_reason = reason || null;
      update.approved_by = null;
      update.approved_at = null;
    }

    const sets = Object.keys(update).map(k => (k === "approved_at" ? `${k}=NOW()` : `${k}=?`));
    const finalParams = Object.values(update).filter(v => v !== "NOW()");
    finalParams.push(id);

    await pool.query(
      `UPDATE remuneration_statements SET ${sets.join(", ")} WHERE id = ?`,
      finalParams
    );

    const [updated] = await pool.query("SELECT * FROM remuneration_statements WHERE id = ?", [id]);
    res.json(shape(updated[0]));
  } catch (error) {
    console.error("Error updating statement:", error);
    res.status(500).json({ success: false, error: "Failed to update statement", message: error.message });
  }
});

// Returns the province_id the manager belongs to (via their office).
async function findUserProvince(managerId) {
  if (!managerId) return null;
  const numericId = String(managerId).replace(/^staff-/, "");
  try {
    const [rows] = await pool.query(
      `SELECT o.province_id
       FROM users u
       JOIN offices o ON o.id = u.office_id
       WHERE u.id = ?`,
      [numericId]
    );
    return rows.length ? rows[0].province_id : null;
  } catch (error) {
    console.error("Error fetching province for manager:", error);
    return null;
  }
}

// Get statements filtered by province_id (based on the manager's office province)
router.get("/province/:province_id", async (req, res) => {
  try {
    const { province_id } = req.params;
    const { period, status } = req.query;

    const [rows] = await pool.query("SELECT * FROM remuneration_statements ORDER BY created_at DESC");
    const statements = [];

    for (const row of rows) {
      const managerProvince = await findUserProvince(row.manager_id);
      if (managerProvince != null && String(managerProvince) === String(province_id)) {
        if (period && row.period !== period) continue;
        if (status && row.status !== status) continue;
        statements.push(row);
      }
    }

    const counts = { total: statements.length, pendingApproval: 0, approved: 0, rejected: 0, finalised: 0 };
    statements.forEach(r => {
      if (r.status === "pending_approval") counts.pendingApproval++;
      else if (r.status === "approved") counts.approved++;
      else if (r.status === "rejected") counts.rejected++;
      else if (r.status === "finalised") counts.finalised++;
    });

    res.json({ statements: statements.map(shape), counts });
  } catch (error) {
    console.error("Error listing statements by province:", error);
    res.status(500).json({ success: false, error: "Failed to list statements by province", message: error.message });
  }
});

module.exports = router;
