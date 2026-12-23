const express = require('express')
const app = express()
const cors = require("cors")
const pool = require("./db");
const http = require("http")
const bodyParser = require("body-parser");
const bcrypt = require("bcrypt");
const dayjs = require('dayjs');

   
app.use(cors())
app.use(express.json())

app.use(bodyParser.urlencoded({ extended: false }));

// Health check endpoint to test DB connection
app.get("/health", async (req, res) => {
    try {
        const [result] = await pool.query("SELECT 1 as status");
        res.json({ status: "ok", message: "Database connection is working", data: result });
    } catch (err) {
        console.log(err);
        res.status(500).json({ status: "error", message: "Database connection failed", error: err.message });
    }
});


app.post("/sign-in", async (req, res) => {
    console.log('login in...');
    try {
        const { email, password } = req.body;
        const [rows] = await pool.query(`SELECT * FROM users WHERE email = ? AND status = 'active'`, [email]);
        console.log(rows);

        if (!rows || rows.length === 0) {
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const userPassword = rows[0].password;
        console.log(userPassword);
        const finalPassword = userPassword.replace("$2y$", "$2b$");
        const isPasswordMatching = bcrypt.compareSync(password, finalPassword);

        if (isPasswordMatching) {
            res.json(rows[0]);
        } else {
            res.status(401).json({ error: "Invalid credentials" });
        }
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Login failed" });
    }
});



  app.get("/get-user/:email", async (req, res) => {
    try {
      const { email } = req.params;
  
      // Get the user by email
      const userResult = await pool.query(`SELECT * FROM users WHERE email = ? AND status = 'active'`, [email]);
      const user = userResult[0][0];
  
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
  
      // Get the role for this user
      const roleResult = await pool.query(`SELECT * FROM role_users WHERE user_id = ?`, [user.id]);
      const role = roleResult[0][0];
  
      const cycle_date =  await pool.query(`SELECT * FROM cycle_dates WHERE loan_officer_id = ? `,[user.id]);

      const office = await pool.query(`SELECT * FROM offices WHERE id = ? `,[user.office_id])
      const provinceResult = await pool.query(`SELECT * FROM province WHERE id = ? `,[office[0][0].province_id])
      const province = provinceResult[0][0]

      // Combine user info with role_id
      const userWithRole = {
        ...user,
        role_id: role ? role.role_id : null,
        cycle_date: cycle_date ? cycle_date.cycle_end_date : null, // handle case if no role is assigned
        province: province ? province.id:null
      };
  
      res.json(userWithRole);
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: "Server error" });
    }
  });



  app.get('/all-kpis',async(req,res)=>{
    try{
         const kpis = await pool.query('SELECT * FROM smart_kpis');
         res.json(kpis[0])
    }catch(err){
        console.log(err)
        res.status(500).json({ error: "Server error" });
    }
  })

  // Add a new smart KPI
app.post('/kpi', async (req, res) => {
  const { role, name, description, scoring, target, position_id,category,weight } = req.body;

  if (!role || !name || !scoring || !target) {
    return res.status(400).json({ error: 'role, name, scoring, and target are required' });
  }

  try {
    const result = await pool.query(
      'INSERT INTO smart_kpis (role, name, description, scoring, target, position_id,category,weight ) VALUES (?, ?, ?, ?, ?,?,?,?)',
      [role, name, description || '', scoring, target,position_id,category,weight]
    );
    res.status(201).json({ message: 'KPI added', kpiId: result[0].insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get a single smart KPI by id
app.get('/kpi/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [rows] = await pool.query('SELECT * FROM smart_kpis WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'KPI not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all KPIs for a specific role
app.get('/kpis/role/:role', async (req, res) => {
  const { role } = req.params;

  try {
    const [rows] = await pool.query('SELECT * FROM smart_kpis WHERE role = ?', [role]);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete a KPI by id
app.delete('/kpi/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [result] = await pool.query('DELETE FROM smart_kpis WHERE id = ?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'KPI not found' });
    res.json({ message: 'KPI deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update/edit a KPI by id
app.put('/kpi/:id', async (req, res) => {
  const { id } = req.params;
  const { role, name, description, scoring, target,position_id,category,weight } = req.body;

  try {
    const [result] = await pool.query(
      'UPDATE smart_kpis SET role = ?, name = ?, description = ?, scoring = ?, target = ?,position_id = ?,category = ?, weight = ? WHERE id = ?',
      [role, name, description, scoring, target,position_id,category,weight ,id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'KPI not found' });
    res.json({ message: 'KPI updated' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});


app.get('/leadership-positions',async(req,res)=>{
  try{
    const leadership_positions = await pool.query("SELECT * FROM job_positions");
    res.json(leadership_positions[0])
  }catch(err){
    console.log(err)
    res.status(500).json({ error: "Server error" });
  }
})



app.get('/all-smart-kpi-scores', async (req, res) => {
  try {
    const scores = await pool.query('SELECT * FROM smart_kpi_score');
    res.json(scores[0]);
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Server error" });
  }
});



// app.get('/smart-kpi-scores/:user_id', async (req, res) => {
//   try {
//     const { user_id } = req.params;

//     const scores = await pool.query(
//       'SELECT * FROM smart_kpi_score WHERE user_id = ?',
//       [user_id]
//     );

//     res.json(scores[0]);
//   } catch (err) {
//     console.log(err);
//     res.status(500).json({ error: "Server error" });
//   }
// });

app.get('/smart-kpi-scores/:user_id/:position_id', async (req, res) => {
  try {
    const { user_id, position_id } = req.params;
    const scores = await pool.query(
      `SELECT 
          s.id AS score_id,
          k.id AS kpi_id,
          s.user_id,
          s.score,

          k.name,
          k.description,
          k.scoring,
          k.target,
          k.role,
          k.position_id,
          k.category,
          k.weight

      FROM smart_kpis k
      LEFT JOIN smart_kpi_score s 
          ON s.kpi_id = k.id 
          AND s.user_id = ?

      WHERE k.position_id = ?`,
      [user_id, position_id]
    );

    res.json(scores[0]);
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Server error" });
  }
});


app.get('/smart-loans', async (req, res) => {
  try {
    const { status, start_date, end_date, office_id, province_id } = req.query;

    if (!status) {
      return res.status(400).json({ error: "status is required" });
    }

    let query = `SELECT * FROM loans WHERE status = ?`;
    let values = [status];

    // If BOTH start and end dates exist
    if (start_date && end_date) {
      query += ` AND created_at BETWEEN ? AND ?`;
      values.push(start_date, end_date);
    }

    // If ONLY start_date exists
    else if (start_date && !end_date) {
      query += ` AND created_at >= ?`;
      values.push(start_date);
    }

    // If ONLY end_date exists
    else if (!start_date && end_date) {
      query += ` AND created_at <= ?`;
      values.push(end_date);
    }

    // Filter by office_id if provided
    if (office_id) {
      query += ` AND office_id = ?`;
      values.push(office_id);
    }

    // Filter by province_id if provided
    if (province_id) {
      query += ` AND province_id = ?`;
      values.push(province_id);
    }

    const [loans] = await pool.query(query, values);

    return res.json({
      success: true,
      count: loans.length,
      data: loans
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Server error" });
  }
});



app.get("/loan/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const [loan] = await pool.query(`SELECT * FROM loans WHERE id = ?`, [id]);

        if (loan.length === 0) {
            return res.status(404).json({ error: "Loan not found" });
        }

        res.json(loan[0]);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Failed to fetch loan" });
    }
})

app.get("/districts",async(req,res)=>{

    try{
        const districts =  await pool.query(`SELECT * FROM districts`);
        res.json(districts[0])
    } catch(err){
        console.log(err)
        res.status(500).json({ error: "Failed to fetch districts" });
    }
})

// KPI Scores APIs
const kpiScoresRouter = require('./api');
const netCashPositionRouter = require('./api/cash-position/net-cash-position');

app.use('/api', kpiScoresRouter);
app.use('/api/kpi-scores', kpiScoresRouter);
app.use('/api/kpi-scores/cash-position', netCashPositionRouter);

const performanceRouter = require('./api/performance');
app.use('/api/performance', performanceRouter);

// Remuneration APIs
const remunerationRouter = require('./api/remuneration');
const remunerationTiersRouter = require('./api/remuneration/tiers');
const remunerationConfigsRouter = require('./api/remuneration/configs');
const remunerationComponentsRouter = require('./api/remuneration/components');
const remunerationComponentValuesRouter = require('./api/remuneration/component-values');
const remunerationCriteriaRouter = require('./api/remuneration/criteria');
const remunerationHousingBandsRouter = require('./api/remuneration/housing-bands');
const remunerationBonusRulesRouter = require('./api/remuneration/bonus-rules');
const remunerationAssignmentsRouter = require('./api/remuneration/assignments');
const remunerationAssessmentsRouter = require('./api/remuneration/assessments');
const remunerationCalculateRouter = require('./api/remuneration/calculate');
const remunerationPerformanceCreteriaRouter = require('./api/remuneration/performance-creteria');
const remunerationManagersRouter = require('./api/remuneration/managers');
const remunerationStatementsRouter = require('./api/remuneration/statements');

app.use('/api/remuneration', remunerationRouter);
app.use('/api/remuneration/tiers', remunerationTiersRouter);
app.use('/api/remuneration/configs', remunerationConfigsRouter);
app.use('/api/remuneration/components', remunerationComponentsRouter);
app.use('/api/remuneration/component-values', remunerationComponentValuesRouter);
app.use('/api/remuneration/criteria', remunerationCriteriaRouter);
app.use('/api/remuneration/housing-bands', remunerationHousingBandsRouter);
app.use('/api/remuneration/bonus-rules', remunerationBonusRulesRouter);
app.use('/api/remuneration/assignments', remunerationAssignmentsRouter);
app.use('/api/remuneration/assessments', remunerationAssessmentsRouter);
app.use('/api/remuneration/calculate', remunerationCalculateRouter);
app.use('/api/remuneration/performance-creteria', remunerationPerformanceCreteriaRouter);
app.use('/api/remuneration/managers', remunerationManagersRouter);
app.use('/api/remuneration/statements', remunerationStatementsRouter);
app.use('/api/statements', remunerationStatementsRouter);

app.get("/offices", async (req, res) => {
    try {
        const [offices] = await pool.query(`SELECT o.*, (SELECT COUNT(*) FROM users WHERE office_id = o.id AND status = 'Active') as user_count FROM offices o WHERE o.id != 67`);
        res.json(offices);
    } catch (err) {
        console.error("Error fetching offices:", err);
        res.status(500).json({ error: "Failed to fetch offices" });
    }
});

app.get("/office-users/:office_id", async (req, res) => {
    try {
        const { office_id } = req.params;

        // 1. Fetch users in the office with role_id = 3 
        const [users] = await pool.query(`
            SELECT u.id, u.first_name, u.last_name, u.email, u.office_id, u.status 
            FROM users u 
            INNER JOIN role_users ru ON u.id = ru.user_id 
            WHERE u.office_id = ? AND ru.role_id = 3 AND u.status = 'active'
        `, [office_id]);

        // 2. Fetch manager_users (role not 3 or 2)
        const [managerUsers] = await pool.query(`
            SELECT u.id, u.first_name, u.last_name, u.email, u.office_id, u.status 
            FROM users u 
            INNER JOIN role_users ru ON u.id = ru.user_id 
            WHERE u.office_id = ? AND ru.role_id NOT IN (2, 3) AND u.status = 'active'
        `, [office_id]);

        // 3. Fetch referral_users (role_id = 11)
        const [referralUsers] = await pool.query(`
            SELECT u.id, u.first_name, u.last_name, u.email, u.office_id, u.status 
            FROM users u 
            INNER JOIN role_users ru ON u.id = ru.user_id 
            WHERE u.office_id = ? AND ru.role_id = 11 AND u.status = 'active'
        `, [office_id]);

        if (users.length === 0) {
            return res.json({ users: [], manager_users: managerUsers, referral_users: referralUsers });
        }

        res.json({
            users,
            manager_users: managerUsers,
            referral_users: referralUsers
        });
    } catch (err) {
        console.error("Error fetching office users data:", err);
        res.status(500).json({ error: "Failed to fetch office users data" });
    }
});


app.post('/overall-score-checkpoint', async (req, res) => {
    try {
        const { office_id, score, type } = req.body;

        if (office_id === undefined || score === undefined) {
            return res.status(400).json({ error: "office_id and score are required" });
        }

        await pool.query(
            `DELETE FROM slms_score_history WHERE office_id = ? AND (type = ? OR (type IS NULL AND ? IS NULL))`,
            [office_id, type || null, type || null]
        );

        await pool.query(
            `INSERT INTO slms_score_history (office_id, score, type, created_at) VALUES (?, ?, ?, NOW())`,
            [office_id, score, type || null]
        );

        res.json({ message: "Score saved successfully" });
    } catch (err) {
        console.error("Error saving score:", err);
        res.status(500).json({ error: "Failed to save score" });
    }
});

app.get('/overall-score-checkpoint', async (req, res) => {
    try {
        const { office_id, type } = req.query;

        if (!office_id) {
            return res.status(400).json({ error: "office_id is required" });
        }

        let query = `SELECT * FROM slms_score_history WHERE office_id = ?`;
        const params = [office_id];

        if (type) {
            query += ` AND type = ?`;
            params.push(type);
        }

        query += ` ORDER BY created_at DESC`;

        const [results] = await pool.query(query, params);

        res.json({
            success: true,
            office_id,
            count: results.length,
            data: results
        });
    } catch (err) {
        console.error("Error fetching overall-score-checkpoint:", err);
        res.status(500).json({ error: "Failed to fetch overall-score-checkpoint" });
    }
});

app.post('/create-smart-priority-actions', async (req, res) => {
  try {
    const { actions, due, urgent, position_id, user_id, office_id } = req.body;

    // Validation
    if (!actions || due === undefined || due === null) {
      return res.status(400).json({
        error: "actions and due are required"
      });
    }

    // Ensure due is numeric
    if (!due) {
      return res.status(400).json({
        error: "due must be a valid number"
      });
    }

    const query = `
      INSERT INTO smart_priority_actions (actions, due, urgent, status, position_id, user_id, office_id, created_date, updated_at)
      VALUES (?, ?, ?, 0, ?, ?, ?, NOW(), NOW())
    `;

    const [result] = await pool.query(query, [actions, due, urgent || 0, position_id || null, user_id || null, office_id || null]);

    // Fetch the inserted row
    const [newRow] = await pool.query(
      `SELECT * FROM smart_priority_actions WHERE id = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: "Smart priority action created successfully",
      data: newRow[0]
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: "Server error"
    });
  }
});

app.get("/smart-priority-actions", async (req, res) => {
  try {
    const { start_date, end_date, user_id, office_id, position_id, status } = req.query;

    // Get today's date as default
    const today = new Date().toISOString().split('T')[0];

    // Use provided dates or default to today
    const startDate = start_date || today;
    const endDate = end_date || today;

    let query = `
      SELECT * 
      FROM smart_priority_actions 
      WHERE status = 0 
      AND created_date BETWEEN ? AND ?
    `;

    let values = [startDate, endDate];


    // Add optional filters
    if (user_id) {
      query += ` AND user_id = ?`;
      values.push(user_id);
    }

    if (office_id) {
      query += ` AND office_id = ?`;
      values.push(office_id);
    }

    if (position_id) {
      query += ` AND position_id = ?`;
      values.push(position_id);
    }

    if (status !== undefined) {
      query += ` AND status = ?`;
      values.push(status);
    }

    query += ` ORDER BY created_date DESC`;

    const [actions] = await pool.query(query, values);

    return res.json({
      success: true,
      count: actions.length,
      data: actions
    });

  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Failed to fetch smart priority actions" });
  }
});


// Get all staff active users, byOffice, byProvince
app.get("/staff", async (req, res) => {
    try {
        const { office_id, province_id } = req.query;

        let query = `SELECT * FROM users WHERE status = 'active'`;
        let values = [];

        // Filter by office_id if provided
        if (office_id) {
            query += ` AND office_id = ?`;
            values.push(office_id);
        }

        // Filter by province_id if provided
        if (province_id) {
            query += ` AND province_id = ?`;
            values.push(province_id);
        }

        const [staff] = await pool.query(query, values);
        res.json(staff);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Failed to fetch staff" });
    }
});


app.get("/staffbyPosition", async (req, res) => {
    try {
        const { position_id, office_id, province_id } = req.query;

        let query = `SELECT * FROM users WHERE status = 'active'`;
        let values = [];

        // Filter by position_id if provided
        if (position_id) {
            query += ` AND job_position = ?`;
            values.push(position_id);
        }

        // Filter by office_id if provided
        if (office_id) {
            query += ` AND office_id = ?`;
            values.push(office_id);
        }

        // Filter by province_id if provided
        if (province_id) {
            query += ` AND province_id = ?`;
            values.push(province_id);
        }

        const [staff] = await pool.query(query, values);
        res.json(staff);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Failed to fetch staff" });
    }
});

// Get branch stats by office_id
app.get("/branch-stats", async (req, res) => {
    try {
        const { office_id } = req.query;

        if (!office_id) {
            return res.status(400).json({ error: "office_id is required" });
        }

        // Total staff (active users)
        const [totalStaffResult] = await pool.query(
            `SELECT COUNT(*) as count FROM users WHERE office_id = ? AND status = 'active'`,
            [office_id]
        );

        // Total staff on leave (approved leave_days)
        const [staffOnLeaveResult] = await pool.query(
            `SELECT COUNT(DISTINCT user_id) as count FROM leave_days WHERE office_id = ? AND status = 'approved'`,
            [office_id]
        );

        // Total pending loans
        const [pendingLoansResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans WHERE office_id = ? AND status = 'pending'`,
            [office_id]
        );

        // Total disbursed loans
        const [disbursedLoansResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans WHERE office_id = ? AND status = 'disbursed'`,
            [office_id]
        );

        // Total active clients
        const [activeClientsResult] = await pool.query(
            `SELECT COUNT(*) as count FROM clients WHERE office_id = ? AND status = 'active'`,
            [office_id]
        );

        // Total pending advances
        const [pendingAdvancesResult] = await pool.query(
            `SELECT COUNT(*) as count FROM advances WHERE office_id = ? AND status = 'pending'`,
            [office_id]
        );

        // Total approved advances
        const [approvedAdvancesResult] = await pool.query(
            `SELECT COUNT(*) as count FROM advances WHERE office_id = ? AND status = 'approved'`,
            [office_id]
        );

        // Total pending expenses
        const [pendingExpensesResult] = await pool.query(
            `SELECT COUNT(*) as count FROM expenses WHERE office_id = ? AND status = 'pending'`,
            [office_id]
        );

        // Total tickets open
        const [openTicketsResult] = await pool.query(
            `SELECT COUNT(*) as count FROM tickets WHERE status = 'open'`,
            []
        );

        // Total loan portfolio (sum of principal for disbursed loans)
        const [loanPortfolioResult] = await pool.query(
            `SELECT COALESCE(SUM(principal), 0) as total FROM loans WHERE office_id = ? AND status = 'disbursed'`,
            [office_id]
        );

        // Total pending loan transactions
        const [pendingTransactionsResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loan_transactions WHERE office_id = ?`,
            [office_id]
        );

        return res.json({
            success: true,
            data: {
                office_id: parseInt(office_id),
                total_staff: totalStaffResult[0].count,
                staff_on_leave: staffOnLeaveResult[0].count,
                pending_loans: pendingLoansResult[0].count,
                disbursed_loans: disbursedLoansResult[0].count,
                active_clients: activeClientsResult[0].count,
                pending_advances: pendingAdvancesResult[0].count,
                approved_advances: approvedAdvancesResult[0].count,
                pending_expenses: pendingExpensesResult[0].count,
                open_tickets: openTicketsResult[0].count,
                loan_portfolio: loanPortfolioResult[0].total,
                pending_transactions: pendingTransactionsResult[0].count
            }
        });

    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Failed to fetch branch stats" });
    }
});

/**
 * GET /smart-alerts
 * Fetch alerts with filtering support
 */
app.get('/smart-alerts', async (req, res) => {
  try {
    const {
      user_id,
      position_id,
      office_id,
      kpi_id,
      type,
      priority,
      category,
      unread_only = 'true',
      limit = 50
    } = req.query;

    // Build the query
    let sql = `
      SELECT * FROM smart_alerts 
      WHERE is_dismissed = 0 
        AND (expires_at IS NULL OR expires_at > NOW())
    `;
    const params = [];

    // Add filters
    if (user_id || position_id || office_id) {
      sql += ` AND (`;
      const orConditions = [];
      
      if (user_id) {
        orConditions.push(`user_id = ?`);
        params.push(parseInt(user_id));
      }
      if (position_id) {
        orConditions.push(`position_id = ?`);
        params.push(parseInt(position_id));
      }
      if (office_id) {
        orConditions.push(`office_id = ?`);
        params.push(parseInt(office_id));
      }
      
      sql += orConditions.join(' OR ') + `)`;
    }

    if (kpi_id) {
      sql += ` AND kpi_id = ?`;
      params.push(parseInt(kpi_id));
    }

    if (type) {
      sql += ` AND type = ?`;
      params.push(type);
    }

    if (priority) {
      sql += ` AND priority = ?`;
      params.push(priority);
    }

    if (category) {
      sql += ` AND category = ?`;
      params.push(category);
    }

    if (unread_only === 'true') {
      sql += ` AND is_read = 0`;
    }

    // Order by priority and date
    sql += `
      ORDER BY 
        FIELD(priority, 'critical', 'high', 'medium', 'low'),
        created_at DESC
      LIMIT ?
    `;
    params.push(parseInt(limit));

    const [alerts] = await pool.query(sql, params);

    res.json({
      success: true,
      data: alerts,
      count: alerts.length
    });

  } catch (error) {
    console.error('Error fetching alerts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch alerts'
    });
  }
});

/**
 * POST /smart-alerts
 * Create a new alert
 */
app.post('/smart-alerts', async (req, res) => {
  try {
    const {
      type = 'info',
      priority = 'medium',
      message,
      title,
      category,
      source = 'system',
      kpi_id,
      position_id,
      office_id,
      province_id,
      user_id,
      action_url,
      action_label,
      expires_at,
      metadata
    } = req.body;

    if (!message) {
      return res.status(400).json({
        success: false,
        error: 'Message is required'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO smart_alerts 
        (type, priority, message, title, category, source, kpi_id, position_id, office_id, 
         province_id, user_id, action_url, action_label, expires_at, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [type, priority, message, title, category, source, kpi_id, position_id, office_id,
       province_id, user_id, action_url, action_label, expires_at, 
       metadata ? JSON.stringify(metadata) : null]
    );

    // Fetch the inserted row
    const [newAlert] = await pool.query(
      `SELECT * FROM smart_alerts WHERE id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      data: newAlert[0],
      message: 'Alert created successfully'
    });

  } catch (error) {
    console.error('Error creating alert:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create alert'
    });
  }
});

/**
 * GET /smart-alerts/:id
 * Get a single alert by id
 */
app.get('/smart-alerts/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const [alerts] = await pool.query(
      `SELECT * FROM smart_alerts WHERE id = ?`,
      [id]
    );

    if (alerts.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Alert not found'
      });
    }

    res.json({
      success: true,
      data: alerts[0]
    });

  } catch (error) {
    console.error('Error fetching alert:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch alert'
    });
  }
});

/**
 * PATCH /smart-alerts/:id
 * Update alert status (mark as read, dismiss, etc.)
 */
app.patch('/smart-alerts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { is_read, is_dismissed, type, priority, message, title, category } = req.body;

    const updates = [];
    const params = [];

    if (typeof is_read !== 'undefined') {
      updates.push('is_read = ?');
      params.push(is_read ? 1 : 0);
    }

    if (typeof is_dismissed !== 'undefined') {
      updates.push('is_dismissed = ?');
      params.push(is_dismissed ? 1 : 0);
    }

    if (type) {
      updates.push('type = ?');
      params.push(type);
    }

    if (priority) {
      updates.push('priority = ?');
      params.push(priority);
    }

    if (message) {
      updates.push('message = ?');
      params.push(message);
    }

    if (title) {
      updates.push('title = ?');
      params.push(title);
    }

    if (category) {
      updates.push('category = ?');
      params.push(category);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No valid update fields provided'
      });
    }

    params.push(id);

    const [result] = await pool.query(
      `UPDATE smart_alerts SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        error: 'Alert not found'
      });
    }

    // Fetch the updated alert
    const [updatedAlert] = await pool.query(
      `SELECT * FROM smart_alerts WHERE id = ?`,
      [id]
    );

    res.json({
      success: true,
      data: updatedAlert[0],
      message: 'Alert updated successfully'
    });

  } catch (error) {
    console.error('Error updating alert:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update alert'
    });
  }
});

/**
 * DELETE /smart-alerts/:id
 * Delete an alert
 */
app.delete('/smart-alerts/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await pool.query('DELETE FROM smart_alerts WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        error: 'Alert not found'
      });
    }

    res.json({
      success: true,
      message: 'Alert deleted successfully'
    });

  } catch (error) {
    console.error('Error deleting alert:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete alert'
    });
  }
});

// Get loan consultant stats
app.get("/loan-consultant-stats", async (req, res) => {
    try {
        const { start_date, end_date, office_id, province_id, user_id } = req.query;

        // Build base WHERE clause
        let baseWhere = "WHERE 1=1";
        const params = [];

        // Date range filter
        if (start_date && end_date) {
            baseWhere += ` AND l.created_at BETWEEN ? AND ?`;
            params.push(start_date, end_date);
        } else if (start_date) {
            baseWhere += ` AND l.created_at >= ?`;
            params.push(start_date);
        } else if (end_date) {
            baseWhere += ` AND l.created_at <= ?`;
            params.push(end_date);
        }

        // Office filter
        if (office_id) {
            baseWhere += ` AND l.office_id = ?`;
            params.push(office_id);
        }

        // Province filter (join with offices table)
        let provinceJoin = '';
        if (province_id) {
            provinceJoin = ` JOIN offices o ON l.office_id = o.id`;
            baseWhere += ` AND o.province_id = ?`;
            params.push(province_id);
        }

        // User/Loan Officer filter
        if (user_id) {
            baseWhere += ` AND l.loan_officer_id = ?`;
            params.push(user_id);
        }

        // New Applications (status = 'pending')
        const [newApplicationsResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans l ${provinceJoin} ${baseWhere} AND l.status = 'pending'`,
            params
        );

        // Under Review (status = 'under_review' and created_at > 3 days)
        const [underReviewResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans l ${provinceJoin} ${baseWhere} AND l.status = 'pending' AND l.created_at < DATE_SUB(NOW(), INTERVAL 3 DAY)`,
            params
        );

        // Approved (status = 'approved')
        const [approvedResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans l ${provinceJoin} ${baseWhere} AND l.status = 'approved'`,
            params
        );

        // Disbursed (status = 'disbursed')
        const [disbursedResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans l ${provinceJoin} ${baseWhere} AND l.status = 'disbursed'`,
            params
        );

        // Total Loans
        const [totalLoansResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans l ${provinceJoin} ${baseWhere}`,
            params
        );

        // Pending Loans (status = 'pending' or 'new' or 'under_review')
        const [pendingLoansResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans l ${provinceJoin} ${baseWhere} AND l.status IN ('pending', 'new', 'under_review')`,
            params
        );

        // Declined (status = 'declined' or 'rejected')
        const [declinedResult] = await pool.query(
            `SELECT COUNT(*) as count FROM loans l ${provinceJoin} ${baseWhere} AND l.status IN ('declined', 'rejected')`,
            params
        );

        return res.json({
            success: true,
            data: {
                new_applications: newApplicationsResult[0].count,
                under_review: underReviewResult[0].count,
                approved: approvedResult[0].count,
                disbursed: disbursedResult[0].count,
                total_loans: totalLoansResult[0].count,
                pending_loans: pendingLoansResult[0].count,
                declined: declinedResult[0].count
            }
        });

    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Failed to fetch loan consultant stats" });
    }
});

/**
 * POST /smart-alerts/mark-all-read
 * Mark all alerts as read for a user/position
 */
app.post('/smart-alerts/mark-all-read', async (req, res) => {
  try {
    const { user_id, position_id, office_id } = req.body;

    let sql = `UPDATE smart_alerts SET is_read = 1 WHERE is_read = 0`;
    const params = [];

    if (user_id || position_id || office_id) {
      sql += ` AND (`;
      const orConditions = [];
      
      if (user_id) {
        orConditions.push(`user_id = ?`);
        params.push(user_id);
      }
      if (position_id) {
        orConditions.push(`position_id = ?`);
        params.push(position_id);
      }
      if (office_id) {
        orConditions.push(`office_id = ?`);
        params.push(office_id);
      }
      
      sql += orConditions.join(' OR ') + `)`;
    }

    const [result] = await pool.query(sql, params);

    res.json({
      success: true,
      message: `${result.affectedRows} alerts marked as read`
    });

  } catch (error) {
    console.error('Error marking all alerts as read:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to mark all alerts as read'
    });
  }
});



// =======================================================
// HELPERS (used by all 18 company endpoints)
// =======================================================
async function getAllOffices(pool) {
  const [offices] = await pool.query(`SELECT id FROM offices WHERE id != 67`);
  return offices; // [{id}, ...]
}


function avg(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

// =======================================================
// 1) STAFF ADEQUACY (company avg of branch scores)
// =======================================================
app.get("/staff-adequacy/company", async (req, res) => {
  try {
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_normalized_score: 0,
        weight: "25%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [rows] = await pool.query(
        `
        SELECT COUNT(DISTINCT u.id) AS total
        FROM users u
        INNER JOIN role_users ur ON ur.user_id = u.id
        WHERE ur.role_id = 3
        AND u.status = 'active'
        AND u.office_id = ?
      `,
        [office_id]
      );

      const ActualLCs = rows[0]?.total || 0;

      let normalized_score = (ActualLCs / 10) * 100;
      if (normalized_score > 100) normalized_score = 100;
      if (normalized_score < 0) normalized_score = 0;

      scores.push(normalized_score);
    }

    const average_normalized_score = avg(scores);
    const percentage_point = average_normalized_score * 0.25;

    res.json({
      offices_count: scores.length,
      average_normalized_score: average_normalized_score.toFixed(2),
      weight: "25%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

// =======================================================
// 2) PRODUCTIVITY ACHIEVEMENT (company avg of branch scores)
// =======================================================
app.get("/productivity-achievement/company", async (req, res) => {
  try {
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_normalized_score: 0,
        weight: "30%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let branch_total_given_out = 0;
      let consultant_count = 0;

      for (const user of consultants) {
        const cycleEndDay = user.cycle_end_date ? parseInt(user.cycle_end_date) : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf("month");
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, "day");

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, "month").startOf("month");
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, "day");
        }

        const start_date = cycleDate.format("YYYY-MM-DD");
        const end_date = cycleDate.add(1, "month").subtract(1, "day").format("YYYY-MM-DD");

        const [loans] = await pool.query(`SELECT id FROM loans WHERE loan_officer_id = ?`, [
          user.id,
        ]);
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT debit, credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `,
          [loanIds, start_date, end_date]
        );

        let given_out = 0;

        transactions.forEach((t) => {
          if (t.transaction_type === "disbursement") {
            given_out += Number(t.debit) || 0;
          }

          if (t.transaction_type === "repayment" && t.payment_apply_to === "reloan_payment") {
            const reloan_amount = (Number(t.balance_bf) || 0) - (Number(t.credit) || 0);
            given_out += reloan_amount;
          }
        });

        const [carryOver] = await pool.query(
          `
          SELECT amount
          FROM carry_overs
          WHERE user_id = ?
            AND cycle_date = ?
            AND status = 'active'
        `,
          [user.id, start_date]
        );

        const carryOverAmount = carryOver.length ? Number(carryOver[0].amount) : 0;

        given_out += carryOverAmount;

        branch_total_given_out += given_out;
        consultant_count++;
      }

      const average_disbursement =
        consultant_count > 0 ? branch_total_given_out / consultant_count : 0;

      let normalized_score = (average_disbursement / 40000) * 100;
      if (normalized_score < 0) normalized_score = 0;

      scores.push(normalized_score);
    }

    const average_normalized_score = avg(scores);
    const percentage_point = average_normalized_score * 0.30;

    return res.json({
      offices_count: scores.length,
      average_normalized_score: average_normalized_score.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 3) VACANCY IMPACT (company avg of branch scores)
// =======================================================
app.get("/vacancy-impact/company", async (req, res) => {
  try {
    const AuthorizedPositions = 10;
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        authorized_positions_per_office: AuthorizedPositions,
        average_normalized_score: 0,
        weight: "20%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [rows] = await pool.query(
        `
        SELECT COUNT(DISTINCT u.id) AS total
        FROM users u
        INNER JOIN role_users ur ON ur.user_id = u.id
        WHERE ur.role_id = 3
        AND u.status = 'active'
        AND u.office_id = ?
      `,
        [office_id]
      );

      const ActualLCs = rows[0]?.total || 0;

      const Vacancies = AuthorizedPositions - ActualLCs;
      const adjustedVacancies = Vacancies < 0 ? 0 : Vacancies;

      let NormalizedScore = 1 - adjustedVacancies / AuthorizedPositions;
      if (NormalizedScore < 0) NormalizedScore = 0;
      if (NormalizedScore > 1) NormalizedScore = 1;

      scores.push(NormalizedScore);
    }

    const average_normalized_score = avg(scores);
    const percentage_point = average_normalized_score * 0.20;

    res.json({
      offices_count: scores.length,
      authorized_positions_per_office: AuthorizedPositions,
      average_normalized_score: Number(average_normalized_score.toFixed(4)),
      weight: "20%",
      percentage_point: Number(percentage_point.toFixed(4)),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

// =======================================================
// 4) PORTFOLIO LOAD BALANCE (company avg of branch scores)
// =======================================================
app.get("/portfolio-load-balance/company", async (req, res) => {
  try {
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: "0%",
        weight: "25%",
        percentage_point: 0,
      });
    }

    const scores = [];
    const lowerBound = 70000;
    const upperBound = 110000;

    for (const office of offices) {
      const office_id = office.id;

      // 1️⃣ GET ACTIVE LOANS
      const [loans] = await pool.query(
        `
        SELECT 
          l.id,
          l.principal
        FROM loans l
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
        AND l.status = 'disbursed'
      `,
        [office_id]
      );

      let total_outstanding = 0;

      for (let loan of loans) {
        const [repayments] = await pool.query(
          `
          SELECT SUM(credit) as total_repaid
          FROM loan_transactions
          WHERE loan_id = ?
          AND transaction_type = 'repayment'
          AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        `,
          [loan.id]
        );

        const total_repaid = Number(repayments[0]?.total_repaid) || 0;
        const outstanding = (Number(loan.principal) || 0) - total_repaid;

        if (outstanding > 0) total_outstanding += outstanding;
      }

      // 2️⃣ GET LOAN CONSULTANTS
      const [consultants] = await pool.query(
        `
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
        AND u.status = 'active'
        AND u.office_id = ?
      `,
        [office_id]
      );

      const total_lcs = consultants.length;
      if (total_lcs === 0) continue;

      const portfolio_per_lc = total_outstanding / total_lcs;

      let score = 100;

      if (portfolio_per_lc < lowerBound) {
        const deviationPercent = Math.abs(portfolio_per_lc - lowerBound) / lowerBound;
        score = 100 - deviationPercent * 50;
      }

      if (portfolio_per_lc > upperBound) {
        const deviationPercent = Math.abs(portfolio_per_lc - upperBound) / upperBound;
        score = 100 - deviationPercent * 50;
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.25;

    return res.json({
      offices_count: scores.length,
      average_score: average_score.toFixed(2) + "%",
      weight: "25%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 5) VOLUME ACHIEVEMENT (company avg of branch scores)
// =======================================================
app.get("/volume-achievement/company", async (req, res) => {
  try {
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        branch_target: "420000",
        average_normalized_score: 0,
        weight: "25%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let branch_total_given_out = 0;

      for (const user of consultants) {
        const cycleEndDay = user.cycle_end_date ? parseInt(user.cycle_end_date) : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf("month");
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, "day");

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, "month").startOf("month");
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, "day");
        }

        const start_date = cycleDate.format("YYYY-MM-DD");
        const end_date = cycleDate.add(1, "month").subtract(1, "day").format("YYYY-MM-DD");

        const [loans] = await pool.query(`SELECT id FROM loans WHERE loan_officer_id = ?`, [
          user.id,
        ]);
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT debit, credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `,
          [loanIds, start_date, end_date]
        );

        let given_out = 0;

        transactions.forEach((t) => {
          if (t.transaction_type === "disbursement") {
            given_out += Number(t.debit) || 0;
          }

          if (t.transaction_type === "repayment" && t.payment_apply_to === "reloan_payment") {
            const reloan_amount = (Number(t.balance_bf) || 0) - (Number(t.credit) || 0);
            given_out += reloan_amount;
          }
        });

        const [carryOver] = await pool.query(
          `
          SELECT amount
          FROM carry_overs
          WHERE user_id = ?
            AND cycle_date = ?
            AND status = 'active'
        `,
          [user.id, start_date]
        );

        const carryOverAmount = carryOver.length ? Number(carryOver[0].amount) : 0;

        given_out += carryOverAmount;
        branch_total_given_out += given_out;
      }

      const normalized_score = (branch_total_given_out / 420000) * 100;
      scores.push(normalized_score);
    }

    const average_normalized_score = avg(scores);
    const percentage_point = average_normalized_score * 0.25;

    return res.json({
      offices_count: scores.length,
      branch_target: "420000",
      average_normalized_score: average_normalized_score.toFixed(2),
      weight: "25%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 6) PORTFOLIO QUALITY (company avg of branch scores)
// =======================================================
app.get("/portfolio-quality/company", async (req, res) => {
  try {
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: "0%",
        weight: "35%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [loans] = await pool.query(
        `
        SELECT 
          l.id,
          l.principal,
          l.first_repayment_date
        FROM loans l
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
        AND l.status = 'disbursed'
      `,
        [office_id]
      );

      let total_outstanding = 0;
      let overdue_outstanding = 0;
      const today = new Date();

      for (let loan of loans) {
        const [repayments] = await pool.query(
          `
          SELECT SUM(credit) as total_repaid
          FROM loan_transactions
          WHERE loan_id = ?
          AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        `,
          [loan.id]
        );

        const total_repaid = Number(repayments[0]?.total_repaid) || 0;
        const outstanding = (Number(loan.principal) || 0) - total_repaid;

        if (outstanding > 0) {
          total_outstanding += outstanding;

          const dueDate = new Date(loan.first_repayment_date);
          const diffDays = (today - dueDate) / (1000 * 60 * 60 * 24);

          if (diffDays > 30) overdue_outstanding += outstanding;
        }
      }

      if (total_outstanding === 0) {
        scores.push(100);
        continue;
      }

      const PAR = overdue_outstanding / total_outstanding;

      let score = 100;
      if (PAR > 0.08) {
        const excess = PAR - 0.08;
        score = 100 - excess * 5 * 100;
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.35;

    return res.json({
      offices_count: scores.length,
      average_score: average_score.toFixed(2) + "%",
      weight: "35%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 7) COLLECTION EFFICIENCY (company avg of branch scores)
// =======================================================
app.get("/collection-efficiency/company", async (req, res) => {
  try {
    const BENCHMARK = 71.64;
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        benchmark: "71.64%",
        average_score: 0,
        weight: "30%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let total_outstanding = 0;
      let branch_total_collections = 0;

      for (const user of consultants) {
        const cycleEndDay = user.cycle_end_date ? parseInt(user.cycle_end_date) : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf("month");
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, "day");

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, "month").startOf("month");
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, "day");
        }

        const start_date = cycleDate.format("YYYY-MM-DD");
        const end_date = cycleDate.add(1, "month").subtract(1, "day").format("YYYY-MM-DD");

        const [loans] = await pool.query(`SELECT id, principal FROM loans WHERE loan_officer_id = ?`, [
          user.id,
        ]);

        for (let loan of loans) {
          const principal = Number(loan.principal) || 0;
          const outstanding = principal * 0.4 + principal;
          total_outstanding += outstanding;
        }

        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `,
          [loanIds, start_date, end_date]
        );

        let total_collected = 0;

        transactions.forEach((t) => {
          if (t.transaction_type === "repayment") {
            if (t.payment_apply_to === "reloan_payment") {
              total_collected += Number(t.balance_bf) || 0;
            }
            if (["full_payment", "part_payment"].includes(t.payment_apply_to)) {
              total_collected += Number(t.credit) || 0;
            }
          }
        });

        branch_total_collections += total_collected;
      }

      const collections_rate =
        total_outstanding > 0 ? (branch_total_collections / total_outstanding) * 100 : 0;

      let score = (collections_rate / BENCHMARK) * 100;
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.30;

    return res.json({
      offices_count: scores.length,
      benchmark: "71.64%",
      average_score: average_score.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

app.get('/vetting-compliance-rate/company', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        x.office_id,
        x.total_loans,
        x.fully_documented_loans,
        CASE
          WHEN x.total_loans = 0 THEN 0
          ELSE (x.fully_documented_loans / x.total_loans) * 100
        END AS compliance_percent,
        CASE
          WHEN x.total_loans = 0 THEN 0
          WHEN (x.fully_documented_loans / x.total_loans) * 100 >= 80
            THEN (x.fully_documented_loans / x.total_loans) * 100
          ELSE 0
        END AS office_score
      FROM (
        SELECT 
          l.office_id,
          COUNT(DISTINCT l.id) AS total_loans,
          COUNT(DISTINCT CASE
            WHEN ci.client_id IS NOT NULL
              AND c.picture IS NOT NULL
              AND c.picture <> ''
              AND d.record_id IS NOT NULL
              AND nk.client_id IS NOT NULL
              AND l.vetted_by IS NOT NULL
              AND l.verified_by IS NOT NULL
            THEN l.id
          END) AS fully_documented_loans
        FROM loans l
        LEFT JOIN (
          SELECT DISTINCT client_id
          FROM client_identifications
        ) ci ON ci.client_id = l.client_id
        LEFT JOIN clients c 
          ON c.id = l.client_id
        LEFT JOIN (
          SELECT DISTINCT record_id
          FROM documents
        ) d ON d.record_id = l.client_id
        LEFT JOIN (
          SELECT DISTINCT client_id
          FROM client_next_of_kin
        ) nk ON nk.client_id = l.client_id
        GROUP BY l.office_id
      ) x
    `);

    if (!rows.length) {
      return res.json({
        offices_count: 0,
        average_score: "0%",
        weight: "10%",
        percentage_point: 0
      });
    }

    const offices_count = rows.length;
    const average_score =
      rows.reduce((sum, row) => sum + (Number(row.office_score) || 0), 0) / offices_count;

    const percentage_point = average_score * 0.10;

    return res.json({
      offices_count,
      office_breakdown: rows,
      average_score: average_score.toFixed(2) + "%",
      weight: "10%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 8) YIELD ACHIEVEMENT (company avg of branch scores)
// NOTE: uses percent-style scoring, capped 0-100 like the company version earlier.
// =======================================================
app.get("/yield-achievement/company", async (req, res) => {
  try {
    const TARGET = 0.382; // 38.2%
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        target: "38.2%",
        average_score: "0%",
        weight: "35%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let total_principal_disbursed = 0;
      let total_collected = 0;

      for (const user of consultants) {
        const cycleEndDay = user.cycle_end_date ? parseInt(user.cycle_end_date) : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf("month");
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, "day");

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, "month").startOf("month");
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, "day");
        }

        const start_date = cycleDate.format("YYYY-MM-DD");
        const end_date = cycleDate.add(1, "month").subtract(1, "day").format("YYYY-MM-DD");

        const [loans] = await pool.query(`SELECT id FROM loans WHERE loan_officer_id = ?`, [
          user.id,
        ]);
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT debit, credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `,
          [loanIds, start_date, end_date]
        );

        transactions.forEach((t) => {
          if (t.transaction_type === "disbursement") {
            total_principal_disbursed += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === "repayment" &&
            ["full_payment", "part_payment", "reloan_payment"].includes(t.payment_apply_to)
          ) {
            total_collected += Number(t.credit) || 0;
          }
        });
      }

      const total_interest_earned = total_collected - total_principal_disbursed;

      const effective_interest_rate =
        total_principal_disbursed > 0 ? total_interest_earned / total_principal_disbursed : 0;

      let score = TARGET > 0 ? (effective_interest_rate / TARGET) * 100 : 0;
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.35;

    return res.json({
      offices_count: scores.length,
      target: "38.2%",
      average_score: average_score.toFixed(2) + "%",
      weight: "35%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 9) PRODUCT DIVERSIFICATION (HHI) (company avg of branch HHIs)
// =======================================================
app.get("/product-diversification/company", async (req, res) => {
  try {
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_HHI: 0,
        weight: "25%",
        percentage_point: 0,
      });
    }

    const hhis = [];

    for (const office of offices) {
      const office_id = office.id;

      const [clients] = await pool.query(
        `
        SELECT working_place
        FROM clients
        WHERE office_id = ?
      `,
        [office_id]
      );

      const total_clients = clients.length;
      if (total_clients === 0) continue;

      const counts = {};
      clients.forEach((c) => {
        const place = c.working_place || "Unknown";
        counts[place] = (counts[place] || 0) + 1;
      });

      let hhi = 0;
      Object.values(counts).forEach((count) => {
        const share = count / total_clients;
        hhi += share * share;
      });

      hhis.push(hhi);
    }

    const average_HHI = avg(hhis);
    const percentage_point = average_HHI * 0.25;

    return res.json({
      offices_count: hhis.length,
      average_HHI: average_HHI.toFixed(4),
      weight: "25%",
      percentage_point: percentage_point.toFixed(4),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 10) PRODUCT RISK SCORE (company avg of branch score ratios)
// NOTE: keeps your ratio-style score (defaulted_rate / 0.2836)
// =======================================================
app.get("/product-risk-score/company", async (req, res) => {
  try {
    const TARGET_DEFAULT_RATE = 0.2836;
    const today = dayjs();

    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: 0,
        weight: "30%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let total_defaulted = 0;

      for (const user of consultants) {
        const [loans] = await pool.query(
          `SELECT id, created_date FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT loan_id, debit, credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
        `,
          [loanIds]
        );

        const loanPaymentsMap = {};
        const loanDisbursementMap = {};

        loans.forEach((l) => {
          loanPaymentsMap[l.id] = false;
          loanDisbursementMap[l.id] = 0;
        });

        transactions.forEach((t) => {
          if (t.transaction_type === "disbursement") {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }
          if (t.transaction_type === "repayment" && t.payment_apply_to === "full_payment") {
            loanPaymentsMap[t.loan_id] = true;
          }
        });

        total_disbursed += Object.values(loanDisbursementMap).reduce((a, b) => a + b, 0);

        loans.forEach((l) => {
          const loanDate = dayjs(l.created_date);
          if (!loanPaymentsMap[l.id] && today.diff(loanDate, "month") > 0) {
            total_defaulted += loanDisbursementMap[l.id];
          }
        });
      }

      const defaulted_rate = total_disbursed > 0 ? total_defaulted / total_disbursed : 0;
      const score = TARGET_DEFAULT_RATE > 0 ? defaulted_rate / TARGET_DEFAULT_RATE : 0;

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.30;

    return res.json({
      offices_count: scores.length,
      average_score: average_score.toFixed(4), // ratio
      weight: "30%",
      percentage_point: percentage_point.toFixed(4),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 11) MONTH-1 DEFAULT PERFORMANCE (company avg of branch scores)
// =======================================================
app.get("/month-1-default-performance/company", async (req, res) => {
  try {
    const today = dayjs();
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: "0%",
        weight: "40%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let month_1_defaulted = 0;

      for (const user of consultants) {
        const [loans] = await pool.query(
          `SELECT id, created_date, status FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT loan_id, debit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `,
          [loanIds]
        );

        const loanDisbursementMap = {};
        const loanMonth1PaymentMap = {};

        loans.forEach((l) => {
          loanDisbursementMap[l.id] = 0;
          loanMonth1PaymentMap[l.id] = false;
        });

        transactions.forEach((t) => {
          if (t.transaction_type === "disbursement") {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }

          if (t.transaction_type === "repayment" && t.payment_apply_to === "full_payment") {
            const loanCreated = loans.find((l) => l.id === t.loan_id)?.created_date;
            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), "month") < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        total_disbursed += Object.values(loanDisbursementMap).reduce((a, b) => a + b, 0);

        loans
          .filter((l) => l.status === "disbursed")
          .forEach((l) => {
            const loanAgeInMonths = today.diff(dayjs(l.created_date), "month");
            if (!loanMonth1PaymentMap[l.id] && loanAgeInMonths >= 1) {
              month_1_defaulted += loanDisbursementMap[l.id];
            }
          });
      }

      const month_1_default_rate = total_disbursed > 0 ? month_1_defaulted / total_disbursed : 0;
      const ratePercent = month_1_default_rate * 100;

      let score = 0;
      if (ratePercent <= 25) {
        score = 100;
      } else {
        score = 100 - (ratePercent - 25) * 5;
        if (score < 0) score = 0;
      }

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.40;

    return res.json({
      offices_count: scores.length,
      average_score: average_score.toFixed(2) + "%",
      weight: "40%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 12) 3-MONTH RECOVERY ACHIEVEMENT (company avg of branch scores)
// =======================================================
app.get("/3-month-recovery-achievement/company", async (req, res) => {
  try {
    const BENCHMARK = 0.5605;
    const today = dayjs();

    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        benchmark: "56.05%",
        average_score: "0%",
        weight: "30%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let month_1_defaulted = 0;
      let recovered_3_months = 0;

      for (const user of consultants) {
        const [loans] = await pool.query(
          `SELECT id, created_date, status FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT loan_id, debit, credit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `,
          [loanIds]
        );

        const loanDisbursementMap = {};
        const loanMonth1PaymentMap = {};

        loans.forEach((l) => {
          loanDisbursementMap[l.id] = 0;
          loanMonth1PaymentMap[l.id] = false;
        });

        transactions.forEach((t) => {
          if (t.transaction_type === "disbursement") {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }

          if (t.transaction_type === "repayment" && t.payment_apply_to === "full_payment") {
            const loanCreated = loans.find((l) => l.id === t.loan_id)?.created_date;
            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), "month") < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        const month1DefaultedLoans = loans.filter((l) => {
          const loanAgeInMonths = today.diff(dayjs(l.created_date), "month");
          return l.status === "disbursed" && !loanMonth1PaymentMap[l.id] && loanAgeInMonths >= 1;
        });

        month1DefaultedLoans.forEach((l) => {
          month_1_defaulted += loanDisbursementMap[l.id];
        });

        month1DefaultedLoans.forEach((l) => {
          transactions.forEach((t) => {
            if (
              t.loan_id === l.id &&
              t.transaction_type === "repayment" &&
              ["full_payment", "part_payment", "reloan_payment"].includes(t.payment_apply_to)
            ) {
              const loanCreated = dayjs(l.created_date);
              const paymentDate = dayjs(t.date);
              const monthsDiff = paymentDate.diff(loanCreated, "month", true);
              if (monthsDiff <= 3) {
                recovered_3_months += Number(t.credit) || 0;
              }
            }
          });
        });
      }

      const recovery_rate_3_months =
        month_1_defaulted > 0 ? recovered_3_months / month_1_defaulted : 0;

      let score = (recovery_rate_3_months / BENCHMARK) * 100;
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.30;

    return res.json({
      offices_count: scores.length,
      benchmark: "56.05%",
      average_score: average_score.toFixed(2) + "%",
      weight: "30%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 13) ROLL RATE CONTROL (company avg of branch scores)
// =======================================================
app.get("/roll-rate-control/company", async (req, res) => {
  try {
    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: "0%",
        weight: "20%",
        percentage_point: 0,
      });
    }

    const scores = [];
    const today = new Date();

    for (const office of offices) {
      const office_id = office.id;

      const [loans] = await pool.query(
        `
        SELECT l.id, l.first_repayment_date
        FROM loans l
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
        AND l.status = 'disbursed'
      `,
        [office_id]
      );

      const total_loans = loans.length;
      if (total_loans === 0) continue;

      let bucket_1_30 = 0;
      let bucket_31_60 = 0;
      let bucket_61_90 = 0;
      let bucket_90_plus = 0;

      for (let loan of loans) {
        const dueDate = new Date(loan.first_repayment_date);
        const diffDays = (today - dueDate) / (1000 * 60 * 60 * 24);

        if (diffDays > 0 && diffDays <= 30) bucket_1_30++;
        else if (diffDays > 30 && diffDays <= 60) bucket_31_60++;
        else if (diffDays > 60 && diffDays <= 90) bucket_61_90++;
        else if (diffDays > 90) bucket_90_plus++;
      }

      const rr_1_30 = bucket_1_30 / total_loans;
      const rr_31_60 = bucket_31_60 / total_loans;
      const rr_61_90 = bucket_61_90 / total_loans;
      const rr_90_plus = bucket_90_plus / total_loans;

      const score = ((rr_1_30 + rr_31_60 + rr_61_90 + rr_90_plus) / 4) * 100;
      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.20;

    return res.json({
      offices_count: scores.length,
      average_score: average_score.toFixed(2) + "%",
      weight: "20%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 14) LONG TERM DELINQUENCY RISK (company avg of branch scores)
// =======================================================
app.get("/long-term-delinquency-risk/company", async (req, res) => {
  try {
    const TARGET = 43.95; // percent
    const today = dayjs();

    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        target: "43.95%",
        average_score: 0,
        weight: "10%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let month_1_default_loans = 0;
      let long_term_delinquent_loans = 0;

      for (const user of consultants) {
        const [loans] = await pool.query(
          `SELECT id, created_date FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT loan_id, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `,
          [loanIds]
        );

        const loanMonth1PaymentMap = {};
        const loanFullPaymentMap = {};

        loans.forEach((l) => {
          loanMonth1PaymentMap[l.id] = false;
          loanFullPaymentMap[l.id] = false;
        });

        transactions.forEach((t) => {
          if (t.transaction_type === "repayment" && t.payment_apply_to === "full_payment") {
            loanFullPaymentMap[t.loan_id] = true;

            const loanCreated = loans.find((l) => l.id === t.loan_id)?.created_date;
            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), "month") < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        const month1Defaults = loans.filter((l) => {
          const ageInMonths = today.diff(dayjs(l.created_date), "month");
          return !loanMonth1PaymentMap[l.id] && ageInMonths >= 1;
        });

        month_1_default_loans += month1Defaults.length;

        month1Defaults.forEach((l) => {
          const ageInMonths = today.diff(dayjs(l.created_date), "month");
          if (!loanFullPaymentMap[l.id] && ageInMonths >= 3) {
            long_term_delinquent_loans++;
          }
        });
      }

      const long_term_default_rate =
        month_1_default_loans > 0 ? long_term_delinquent_loans / month_1_default_loans : 0;

      const ratePercent = long_term_default_rate * 100;

      let score = 100;
      if (ratePercent > TARGET) {
        const excess = ratePercent - TARGET;
        score = 100 - excess * 2;
        if (score < 0) score = 0;
      }

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.10;

    return res.json({
      offices_count: scores.length,
      target: "43.95%",
      average_score: average_score.toFixed(2),
      weight: "10%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 15) REVENUE ACHIEVEMENT (company avg of branch scores)
// =======================================================
app.get("/revenue-achievement/company", async (req, res) => {
  try {
    const EXPECTED_REVENUE = 418600;

    const start_date = dayjs().startOf("month").format("YYYY-MM-DD");
    const end_date = dayjs().endOf("month").format("YYYY-MM-DD");

    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        expected_revenue: EXPECTED_REVENUE,
        average_score: 0,
        weight: "40%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [consultants] = await pool.query(
        `
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let total_revenue = 0;

      for (const user of consultants) {
        const [loans] = await pool.query(`SELECT id FROM loans WHERE loan_officer_id = ?`, [
          user.id,
        ]);
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `,
          [loanIds, start_date, end_date]
        );

        transactions.forEach((t) => {
          if (
            t.transaction_type === "repayment" &&
            ["part_payment", "full_payment", "reloan_payment"].includes(t.payment_apply_to)
          ) {
            total_revenue += Number(t.credit) || 0;
          }
        });
      }

      let score = EXPECTED_REVENUE > 0 ? (total_revenue / EXPECTED_REVENUE) * 100 : 0;
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.40;

    return res.json({
      offices_count: scores.length,
      period: `${start_date} to ${end_date}`,
      expected_revenue: EXPECTED_REVENUE,
      average_score: average_score.toFixed(2),
      weight: "40%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 16) EFFICIENCY RATIO (company avg of branch scores)
// NOTE: kept your exact scoring logic (0.55 / CIR) and 100 cap.
// =======================================================
app.get("/efficiency-ratio/company", async (req, res) => {
  try {
    const start_date = dayjs().startOf("month").format("YYYY-MM-DD");
    const end_date = dayjs().endOf("month").format("YYYY-MM-DD");

    const prev_start_date = dayjs().subtract(1, "month").startOf("month").format("YYYY-MM-DD");
    const prev_end_date = dayjs().subtract(1, "month").endOf("month").format("YYYY-MM-DD");

    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        target: "55%",
        average_score: 0,
        weight: "30%",
        percentage_point: 0,
      });
    }

    const scores = [];

    for (const office of offices) {
      const office_id = office.id;

      const [expenses] = await pool.query(
        `
        SELECT amount
        FROM expenses
        WHERE office_id = ?
          AND date >= ?
          AND date <= ?
      `,
        [office_id, start_date, end_date]
      );

      const operating_costs = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

      const [consultants] = await pool.query(
        `
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `,
        [office_id]
      );

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let total_repayments = 0;

      for (const user of consultants) {
        const [loans] = await pool.query(`SELECT id FROM loans WHERE loan_officer_id = ?`, [
          user.id,
        ]);
        if (!loans.length) continue;

        const loanIds = loans.map((l) => l.id);

        const [transactions] = await pool.query(
          `
          SELECT debit, credit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `,
          [loanIds]
        );

        transactions.forEach((t) => {
          // disbursement in previous month
          if (
            t.transaction_type?.toLowerCase().trim() === "disbursement" &&
            new Date(t.date) >= new Date(prev_start_date) &&
            new Date(t.date) <= new Date(prev_end_date)
          ) {
            total_disbursed += Number(t.debit) || 0;
          }

          // repayments in current month
          if (
            t.transaction_type?.toLowerCase().trim() === "repayment" &&
            new Date(t.date) >= new Date(start_date) &&
            new Date(t.date) <= new Date(end_date) &&
            ["part_payment", "full_payment", "reloan_payment"].includes(
              t.payment_apply_to?.toLowerCase().trim()
            )
          ) {
            total_repayments += Number(t.credit) || 0;
          }
        });
      }

      const income = total_repayments - total_disbursed;
      const CIR = income > 0 ? operating_costs / income : 0;

      let score = CIR > 0 ? 0.55 / CIR : 0;
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score = avg(scores);
    const percentage_point = average_score * 0.30;

    return res.json({
      offices_count: scores.length,
      period: `${start_date} to ${end_date}`,
      target: "55%",
      average_score: average_score.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 17) PROFITABILITY CONTRIBUTION (company avg of branch scores)
// NOTE: This is still "avg of branch ratios" (as requested).
// =======================================================
app.get("/profitability-contribution/company", async (req, res) => {
  try {
    const start_date = dayjs().startOf("month").format("YYYY-MM-DD");
    const end_date = dayjs().endOf("month").format("YYYY-MM-DD");

    // 1) company operating costs
    const [companyExpenses] = await pool.query(
      `
      SELECT amount
      FROM expenses
      WHERE date >= ?
        AND date <= ?
    `,
      [start_date, end_date]
    );

    const company_operating_costs = companyExpenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0
    );

    // 2) company revenue
    const [companyRevenueTx] = await pool.query(
      `
      SELECT credit
      FROM loan_transactions
      WHERE transaction_type = 'repayment'
        AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        AND date >= ?
        AND date <= ?
    `,
      [start_date, end_date]
    );

    const company_revenue = companyRevenueTx.reduce((sum, t) => sum + (Number(t.credit) || 0), 0);

    const company_net_contribution = company_revenue - company_operating_costs;

    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        company_net_contribution: company_net_contribution.toFixed(2),
        average_score: "0%",
        weight: "20%",
        percentage_point: 0,
      });
    }

    const scoresPct = [];

    for (const office of offices) {
      const office_id = office.id;

      // branch operating costs
      const [branchExpenses] = await pool.query(
        `
        SELECT amount
        FROM expenses
        WHERE office_id = ?
          AND date >= ?
          AND date <= ?
      `,
        [office_id, start_date, end_date]
      );

      const branch_operating_costs = branchExpenses.reduce(
        (sum, e) => sum + (Number(e.amount) || 0),
        0
      );

      // branch revenue
      const [branchRevenueTx] = await pool.query(
        `
        SELECT lt.credit
        FROM loan_transactions lt
        JOIN loans l ON l.id = lt.loan_id
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
          AND lt.transaction_type = 'repayment'
          AND lt.payment_apply_to IN ('part_payment','full_payment','reloan_payment')
          AND lt.date >= ?
          AND lt.date <= ?
      `,
        [office_id, start_date, end_date]
      );

      const branch_revenue = branchRevenueTx.reduce((sum, t) => sum + (Number(t.credit) || 0), 0);

      const branch_net_contribution = branch_revenue - branch_operating_costs;

      let score = company_net_contribution !== 0 ? branch_net_contribution / company_net_contribution : 0;
      if (score > 1.5) score = 1.5;
      if (score < 0) score = 0;

      scoresPct.push(score * 100); // store percent up to 150%
    }

    const average_score_pct = avg(scoresPct);
    const avg_ratio = average_score_pct / 100;
    const percentage_point = avg_ratio * 0.20;

    return res.json({
      offices_count: scoresPct.length,
      period: `${start_date} to ${end_date}`,
      company_net_contribution: company_net_contribution.toFixed(2),
      average_score: average_score_pct.toFixed(2) + "%",
      weight: "20%",
      percentage_point: percentage_point.toFixed(2),
    });
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// =======================================================
// 18) GROWTH TRAJECTORY (company avg of branch scores)
// =======================================================
app.get("/growth-trajectory/company", async (req, res) => {
  try {
    // current month
    const currentStart = new Date();
    currentStart.setDate(1);
    currentStart.setHours(0, 0, 0, 0);

    const currentEnd = new Date();
    currentEnd.setMonth(currentEnd.getMonth() + 1);
    currentEnd.setDate(0);
    currentEnd.setHours(23, 59, 59, 999);

    // previous month
    const previousStart = new Date(currentStart);
    previousStart.setMonth(previousStart.getMonth() - 1);

    const previousEnd = new Date(currentStart);
    previousEnd.setDate(0);
    previousEnd.setHours(23, 59, 59, 999);

    const offices = await getAllOffices(pool);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: 0,
        PP: 0,
        currentStart,
        currentEnd,
        previousStart,
        previousEnd,
      });
    }

    const calculateRevenueForOffice = async (office_id, startDate, endDate) => {
      const [transactions] = await pool.query(
        `
        SELECT t.credit
        FROM loan_transactions t
        JOIN loans l ON l.id = t.loan_id
        WHERE l.office_id = ?
          AND t.payment_apply_to IN ('part_payment','full_payment','reloan_payment')
          AND t.date BETWEEN ? AND ?
      `,
        [office_id, startDate, endDate]
      );

      return transactions.reduce((sum, tx) => sum + (Number(tx.credit) || 0), 0);
    };

    const scores = [];
    const moms = [];

    for (const office of offices) {
      const office_id = office.id;

      const currentRevenue = await calculateRevenueForOffice(office_id, currentStart, currentEnd);
      const previousRevenue = await calculateRevenueForOffice(office_id, previousStart, previousEnd);

      let momRevenue = 0;
      if (previousRevenue > 0) {
        momRevenue = (currentRevenue - previousRevenue) / previousRevenue;
      }

      let score = (momRevenue / 0.025) * 100;
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      scores.push(score);
      moms.push(momRevenue);
    }

    const average_score = avg(scores);
    const avg_mom_revenue = avg(moms);
    const PP = average_score;

    return res.json({
      offices_count: scores.length,
      avg_mom_revenue,
      average_score: average_score.toFixed(2),
      PP: PP.toFixed(2),
      currentStart,
      currentEnd,
      previousStart,
      previousEnd,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

//Branch Structure & Staffing Index (BSSI) Branches

//Normalized Score
app.get("/staff-adequacy/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query(`
      SELECT COUNT(DISTINCT u.id) AS total
      FROM users u
      INNER JOIN role_users ur ON ur.user_id = u.id
      WHERE ur.role_id = 3
      AND u.status = 'active'
      AND u.office_id = ?
    `, [id]);

    const [staffRows] = await pool.query(`
      SELECT COUNT(*) AS total_staff
      FROM users
      WHERE office_id = ? AND status = 'Active'
    `, [id]);

    const ActualLCs = rows[0].total;
    const total_staff = staffRows[0]?.total_staff || 0;

    // Normalized Score = (Actual LCs ÷ 10) × 100
    let normalized_score = (ActualLCs / 10) * 100;

    // Optional: Cap at 100%
    if (normalized_score > 100) {
      normalized_score = 100;
    }

    // Percentage Point (PP) = Normalized Score × 25%
    const PercentagePoint = normalized_score * 0.25;

    res.json({
      office_id: id,
      actual_lcs: ActualLCs,
      total_staff,
      normalized_score,
      weight: "25%",
      percentage_point: PercentagePoint
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

//PROVINCE

// Staff Adequacy - Province Average
app.get("/staff-adequacy/province/:province_id", async (req, res) => {
  try {
    const { province_id } = req.params;

    const [rows] = await pool.query(`
      SELECT 
        o.id AS office_id,
        COUNT(DISTINCT u.id) AS total_lcs
      FROM offices o
      LEFT JOIN users u ON u.office_id = o.id
      LEFT JOIN role_users ur ON ur.user_id = u.id AND ur.role_id = 3
      WHERE o.province_id = ?
      GROUP BY o.id
    `, [province_id]);

    const [totalStaffRows] = await pool.query(`
      SELECT COUNT(*) AS total_staff
      FROM users
      WHERE office_id IN (SELECT id FROM offices WHERE province_id = ?) AND status = 'Active'
    `, [province_id]);

    const total_staff = totalStaffRows[0]?.total_staff || 0;

    let officeScores = [];

    rows.forEach(row => {
      const ActualLCs = row.total_lcs;

      let normalized_score = (ActualLCs / 10) * 100;

      if (normalized_score > 100) {
        normalized_score = 100;
      }

      officeScores.push(normalized_score);
    });

    const province_average =
      officeScores.reduce((sum, score) => sum + score, 0) /
      (officeScores.length || 1);

    const PercentagePoint = province_average * 0.25;

    res.json({
      province_id,
      offices_count: officeScores.length,
      total_staff,
      average_normalized_score: province_average,
      weight: "25%",
      percentage_point: PercentagePoint
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

//DISTRICT

// Staff Adequacy - District Average
app.get("/staff-adequacy/district/:district_id", async (req, res) => {
  try {
    const { district_id } = req.params;

    const [rows] = await pool.query(`
      SELECT 
        o.id AS office_id,
        COUNT(DISTINCT u.id) AS total_lcs
      FROM offices o
      LEFT JOIN users u ON u.office_id = o.id
      LEFT JOIN role_users ur ON ur.user_id = u.id AND ur.role_id = 3
      WHERE o.district_id = ?
      GROUP BY o.id
    `, [district_id]);

    const [totalStaffRows] = await pool.query(`
      SELECT COUNT(*) AS total_staff
      FROM users
      WHERE office_id IN (SELECT id FROM offices WHERE district_id = ?) AND status = 'Active'
    `, [district_id]);

    const total_staff = totalStaffRows[0]?.total_staff || 0;

    let DistrictScores = [];

    rows.forEach(row => {
      const ActualLCs = row.total_lcs;

      let normalized_score = (ActualLCs / 10) * 100;

      if (normalized_score > 100) {
        normalized_score = 100;
      }

      DistrictScores.push(normalized_score);
    });

    const district_average =
      DistrictScores.reduce((sum, score) => sum + score, 0) /
      (DistrictScores.length || 1);

    const PercentagePoint = district_average * 0.25;

    res.json({
      district_id,
      offices_count: DistrictScores.length,
      total_staff,
      average_normalized_score: district_average,
      weight: "25%",
      percentage_point: PercentagePoint
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});


app.get('/productivity-achievement/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    // ===============================
    // Get Loan Consultants In Branch
    // ===============================

    const [consultants] = await pool.query(`
      SELECT 
        u.id,
        cd.cycle_end_date
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
      WHERE ru.role_id = 3
        AND u.status = 'active'
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        average_disbursement: 0,
        percentage_point: 0
      });
    }

    let branch_total_given_out = 0;
    let consultant_count = 0;

    for (const user of consultants) {

      const cycleEndDay = user.cycle_end_date
        ? parseInt(user.cycle_end_date)
        : 24;

      const today = dayjs();

      let currentMonth = dayjs().startOf('month');
      let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
      let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

      if (today.isBefore(cycleDate)) {
        let prevMonth = dayjs().subtract(1, 'month').startOf('month');
        cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
        cycleDate = prevMonth.date(cycleDay).add(1, 'day');
      }

      const start_date = cycleDate.format('YYYY-MM-DD');
      const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

      const [loans] = await pool.query(
        `SELECT id FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT debit, credit, transaction_type, payment_apply_to, balance_bf
        FROM loan_transactions
        WHERE loan_id IN (?)
          AND date >= ?
          AND date <= ?
      `, [loanIds, start_date, end_date]);

      let given_out = 0;

      transactions.forEach(t => {

        if (t.transaction_type === 'disbursement') {
          given_out += Number(t.debit) || 0;
        }

        if (
          t.transaction_type === 'repayment' &&
          t.payment_apply_to === 'reloan_payment'
        ) {
          const reloan_amount =
            (Number(t.balance_bf) || 0) -
            (Number(t.credit) || 0);

          given_out += reloan_amount;
        }

      });

      const [carryOver] = await pool.query(`
        SELECT amount
        FROM carry_overs
        WHERE user_id = ?
          AND cycle_date = ?
          AND status = 'active'
      `, [user.id, start_date]);

      const carryOverAmount = carryOver.length
        ? Number(carryOver[0].amount)
        : 0;

      given_out += carryOverAmount;

      branch_total_given_out += given_out;
      consultant_count++;
    }

    const average =
      consultant_count > 0
        ? branch_total_given_out / consultant_count
        : 0;

    // ===============================
    // APPLY PRODUCTIVITY FORMULA
    // ===============================

    const normalized_score = (average / 40000) * 100;
    const percentage_point = normalized_score * 0.30;

    return res.json({
      office_id,
      consultant_count,
      average_disbursement: average.toFixed(2),
      normalized_score: normalized_score.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//province

app.get('/productivity-achievement/province/:province_id', async (req, res) => {
  try {

    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_normalized_score: 0,
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================

    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let branch_total_given_out = 0;
      let consultant_count = 0;

      for (const user of consultants) {

        const cycleEndDay = user.cycle_end_date
          ? parseInt(user.cycle_end_date)
          : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf('month');
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, 'month').startOf('month');
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, 'day');
        }

        const start_date = cycleDate.format('YYYY-MM-DD');
        const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT debit, credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        let given_out = 0;

        transactions.forEach(t => {

          if (t.transaction_type === 'disbursement') {
            given_out += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'reloan_payment'
          ) {
            const reloan_amount =
              (Number(t.balance_bf) || 0) -
              (Number(t.credit) || 0);

            given_out += reloan_amount;
          }

        });

        const [carryOver] = await pool.query(`
          SELECT amount
          FROM carry_overs
          WHERE user_id = ?
            AND cycle_date = ?
            AND status = 'active'
        `, [user.id, start_date]);

        const carryOverAmount = carryOver.length
          ? Number(carryOver[0].amount)
          : 0;

        given_out += carryOverAmount;

        branch_total_given_out += given_out;
        consultant_count++;

      }

      const average =
        consultant_count > 0
          ? branch_total_given_out / consultant_count
          : 0;

      const normalized_score = (average / 40000) * 100;

      province_scores.push(normalized_score);

    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================

    const province_average =
      province_scores.reduce((sum, score) => sum + score, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.30;

    res.json({
      province_id,
      offices_count: province_scores.length,
      average_normalized_score: province_average.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district

app.get('/productivity-achievement/district/:district_id', async (req, res) => {
  try {

    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    // ===============================
    // GET OFFICES IN DISTRICT
    // ===============================

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_normalized_score: 0,
        percentage_point: 0
      });
    }

    let district_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================

    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.status = 'active'
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let branch_total_given_out = 0;
      let consultant_count = 0;

      for (const user of consultants) {

        const cycleEndDay = user.cycle_end_date
          ? parseInt(user.cycle_end_date)
          : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf('month');
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, 'month').startOf('month');
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, 'day');
        }

        const start_date = cycleDate.format('YYYY-MM-DD');
        const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT debit, credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        let given_out = 0;

        transactions.forEach(t => {

          if (t.transaction_type === 'disbursement') {
            given_out += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'reloan_payment'
          ) {
            const reloan_amount =
              (Number(t.balance_bf) || 0) -
              (Number(t.credit) || 0);

            given_out += reloan_amount;
          }

        });

        const [carryOver] = await pool.query(`
          SELECT amount
          FROM carry_overs
          WHERE user_id = ?
            AND cycle_date = ?
            AND status = 'active'
        `, [user.id, start_date]);

        const carryOverAmount = carryOver.length
          ? Number(carryOver[0].amount)
          : 0;

        given_out += carryOverAmount;

        branch_total_given_out += given_out;
        consultant_count++;

      }

      const average =
        consultant_count > 0
          ? branch_total_given_out / consultant_count
          : 0;

      const normalized_score = (average / 40000) * 100;

      district_scores.push(normalized_score);

    }

    // ===============================
    // DISTRICT AVERAGE
    // ===============================

    const district_average =
      district_scores.reduce((sum, score) => sum + score, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.30;

    res.json({
      district_id,
      offices_count: district_scores.length,
      average_normalized_score: district_average.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

app.get("/vacancy-impact/:office_id", async (req, res) => {
  try {
    const { office_id } = req.params;

    const [rows] = await pool.query(`
      SELECT COUNT(DISTINCT u.id) AS total
      FROM users u
      INNER JOIN role_users ur ON ur.user_id = u.id
      WHERE ur.role_id = 3
      AND u.status = 'active'
      AND u.office_id = ?
    `, [office_id]);

    const ActualLCs = rows[0].total;

    const AuthorizedPositions = 10;
    const Vacancies = AuthorizedPositions - ActualLCs;

    // Prevent negative vacancies (if overstaffed)
    const adjustedVacancies = Vacancies < 0 ? 0 : Vacancies;

    // Normalized Score
    let NormalizedScore = 1 - (adjustedVacancies / AuthorizedPositions);

    // Clamp between 0 and 1
    if (NormalizedScore < 0) NormalizedScore = 0;
    if (NormalizedScore > 1) NormalizedScore = 1;

    // Percentage Point (20% weight)
    const PercentagePoint = NormalizedScore * 0.20;

    res.json({
      office_id,
      actual_lcs: ActualLCs,
      authorized_positions: AuthorizedPositions,
      vacancies: adjustedVacancies,
      normalized_score: NormalizedScore,
      weight: "20%",
      percentage_point: PercentagePoint
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});


//province

app.get("/vacancy-impact/province/:province_id", async (req, res) => {
  try {
    const { province_id } = req.params;

    const AuthorizedPositions = 10;

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_normalized_score: 0,
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================

    for (const office of offices) {

      const office_id = office.id;

      const [rows] = await pool.query(`
        SELECT COUNT(DISTINCT u.id) AS total
        FROM users u
        INNER JOIN role_users ur ON ur.user_id = u.id
        WHERE ur.role_id = 3
        AND u.status = 'active'
        AND u.office_id = ?
      `, [office_id]);

      const ActualLCs = rows[0].total;

      const Vacancies = AuthorizedPositions - ActualLCs;

      const adjustedVacancies = Vacancies < 0 ? 0 : Vacancies;

      let NormalizedScore = 1 - (adjustedVacancies / AuthorizedPositions);

      if (NormalizedScore < 0) NormalizedScore = 0;
      if (NormalizedScore > 1) NormalizedScore = 1;

      province_scores.push(NormalizedScore);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================

    const province_average =
      province_scores.reduce((sum, score) => sum + score, 0) /
      (province_scores.length || 1);

    const PercentagePoint = province_average * 0.20;

    res.json({
      province_id,
      offices_count: province_scores.length,
      authorized_positions_per_office: AuthorizedPositions,
      average_normalized_score: province_average,
      weight: "20%",
      percentage_point: PercentagePoint
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

//district

app.get("/vacancy-impact/district/:district_id", async (req, res) => {
  try {
    const { district_id } = req.params;

    const AuthorizedPositions = 10;

    // ===============================
    // GET OFFICES IN DISTRICT
    // ===============================

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_normalized_score: 0,
        percentage_point: 0
      });
    }

    let district_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================

    for (const office of offices) {

      const office_id = office.id;

      const [rows] = await pool.query(`
        SELECT COUNT(DISTINCT u.id) AS total
        FROM users u
        INNER JOIN role_users ur ON ur.user_id = u.id
        WHERE ur.role_id = 3
        AND u.office_id = ?
      `, [office_id]);

      const ActualLCs = rows[0].total;

      const Vacancies = AuthorizedPositions - ActualLCs;

      const adjustedVacancies = Vacancies < 0 ? 0 : Vacancies;

      let NormalizedScore = 1 - (adjustedVacancies / AuthorizedPositions);

      if (NormalizedScore < 0) NormalizedScore = 0;
      if (NormalizedScore > 1) NormalizedScore = 1;

      district_scores.push(NormalizedScore);
    }

    // ===============================
    // DISTRICT AVERAGE
    // ===============================

    const district_average =
      district_scores.reduce((sum, score) => sum + score, 0) /
      (district_scores.length || 1);

    const PercentagePoint = district_average * 0.20;

    res.json({
      district_id,
      offices_count: district_scores.length,
      authorized_positions_per_office: AuthorizedPositions,
      average_normalized_score: district_average,
      weight: "20%",
      percentage_point: PercentagePoint
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

//portfolio-load-balance

app.get('/portfolio-load-balance/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    // ===============================
    // 1️⃣ GET ALL ACTIVE LOANS FOR OFFICE
    // ===============================
    const [loans] = await pool.query(`
      SELECT 
        l.id,
        l.principal
      FROM loans l
      JOIN users u ON u.id = l.loan_officer_id
      WHERE u.office_id = ?
      AND l.status = 'disbursed'
    `, [office_id]);

    let total_outstanding = 0;

    for (let loan of loans) {

      

      // Get total repayments for this loan
      const [repayments] = await pool.query(`
        SELECT SUM(credit) as total_repaid
        FROM loan_transactions
        WHERE loan_id = ?
        AND transaction_type = 'repayment'
        AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
      `, [loan.id]);

      const total_repaid = Number(repayments[0].total_repaid) || 0;

      const outstanding = loan.principal - total_repaid;

      if (outstanding > 0) {
        total_outstanding += outstanding;
      }
    }

    // ===============================
    // 2️⃣ GET LOAN CONSULTANTS (YOUR LOGIC)
    // ===============================
    const [consultants] = await pool.query(`
      SELECT 
        u.id,
        cd.cycle_end_date
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    const total_lcs = consultants.length;

    if (total_lcs === 0) {
      return res.json({
        office_id,
        message: "No loan consultants found",
        score: "0%",
        percentage_point: 0
      });
    }

    // ===============================
    // 3️⃣ PORTFOLIO PER LC
    // ===============================
    const portfolio_per_lc = total_outstanding / total_lcs;

    // ===============================
    // 4️⃣ SCORE CALCULATION
    // ===============================
    const lowerBound = 70000;
    const upperBound = 110000;

    let score = 100;

    if (portfolio_per_lc < lowerBound) {
      const deviationPercent =
        Math.abs(portfolio_per_lc - lowerBound) / lowerBound;
      score = 100 - (deviationPercent * 50);
    }

    if (portfolio_per_lc > upperBound) {
      const deviationPercent =
        Math.abs(portfolio_per_lc - upperBound) / upperBound;
      score = 100 - (deviationPercent * 50);
    }

    if (score < 0) score = 0;

    // ===============================
    // 5️⃣ PERCENTAGE POINT
    // ===============================
    const percentage_point = score * 0.25;

    return res.json({
      office_id,
      total_outstanding: total_outstanding.toFixed(2),
      total_lcs,
      portfolio_per_lc: portfolio_per_lc.toFixed(2),
      score: score.toFixed(2) + "%",
      weight: "25%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//PROVINCE
app.get('/portfolio-load-balance/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: 0,
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // 1️⃣ GET ACTIVE LOANS
      const [loans] = await pool.query(`
        SELECT 
          l.id,
          l.principal
        FROM loans l
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
        AND l.status = 'disbursed'
      `, [office_id]);

      let total_outstanding = 0;

      for (let loan of loans) {

        const [repayments] = await pool.query(`
          SELECT SUM(credit) as total_repaid
          FROM loan_transactions
          WHERE loan_id = ?
          AND transaction_type = 'repayment'
          AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        `, [loan.id]);

        const total_repaid = Number(repayments[0].total_repaid) || 0;

        const outstanding = loan.principal - total_repaid;

        if (outstanding > 0) {
          total_outstanding += outstanding;
        }
      }

      // 2️⃣ GET LOAN CONSULTANTS
      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
        AND u.office_id = ?
      `, [office_id]);

      const total_lcs = consultants.length;

      if (total_lcs === 0) continue;

      // 3️⃣ PORTFOLIO PER LC
      const portfolio_per_lc = total_outstanding / total_lcs;

      // 4️⃣ SCORE CALCULATION
      const lowerBound = 70000;
      const upperBound = 110000;

      let score = 100;

      if (portfolio_per_lc < lowerBound) {
        const deviationPercent =
          Math.abs(portfolio_per_lc - lowerBound) / lowerBound;
        score = 100 - (deviationPercent * 50);
      }

      if (portfolio_per_lc > upperBound) {
        const deviationPercent =
          Math.abs(portfolio_per_lc - upperBound) / upperBound;
        score = 100 - (deviationPercent * 50);
      }

      if (score < 0) score = 0;

      province_scores.push(score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, score) => sum + score, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.25;

    res.json({
      province_id,
      offices_count: province_scores.length,
      average_score: province_average.toFixed(2) + "%",
      weight: "25%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


// LOAN CONSULTANT PERFORMANCE INDEX (LCPI)

//Volume Achievement
app.get('/volume-achievement/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    // ===============================
    // Get Loan Consultants In Branch
    // ===============================

    const [consultants] = await pool.query(`
      SELECT 
        u.id,
        cd.cycle_end_date
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        total_disbursement: 0,
        percentage_point: 0
      });
    }

    let branch_total_given_out = 0;
    let consultant_count = 0;

    for (const user of consultants) {

      const cycleEndDay = user.cycle_end_date
        ? parseInt(user.cycle_end_date)
        : 24;

      const today = dayjs();

      let currentMonth = dayjs().startOf('month');
      let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
      let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

      if (today.isBefore(cycleDate)) {
        let prevMonth = dayjs().subtract(1, 'month').startOf('month');
        cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
        cycleDate = prevMonth.date(cycleDay).add(1, 'day');
      }

      const start_date = cycleDate.format('YYYY-MM-DD');
      const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

      const [loans] = await pool.query(
        `SELECT id FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT debit, credit, transaction_type, payment_apply_to, balance_bf
        FROM loan_transactions
        WHERE loan_id IN (?)
          AND date >= ?
          AND date <= ?
      `, [loanIds, start_date, end_date]);

      let given_out = 0;

      transactions.forEach(t => {

        if (t.transaction_type === 'disbursement') {
          given_out += Number(t.debit) || 0;
        }

        if (
          t.transaction_type === 'repayment' &&
          t.payment_apply_to === 'reloan_payment'
        ) {
          const reloan_amount =
            (Number(t.balance_bf) || 0) -
            (Number(t.credit) || 0);

          given_out += reloan_amount;
        }

      });

      const [carryOver] = await pool.query(`
        SELECT amount
        FROM carry_overs
        WHERE user_id = ?
          AND cycle_date = ?
          AND status = 'active'
      `, [user.id, start_date]);

      const carryOverAmount = carryOver.length
        ? Number(carryOver[0].amount)
        : 0;

      given_out += carryOverAmount;

      branch_total_given_out += given_out;
      consultant_count++;
    }

    // ===============================
    // APPLY VOLUME FORMULA
    // ===============================

    const normalized_score = (branch_total_given_out / 420000) * 100;
    const percentage_point = normalized_score * 0.25;

    return res.json({
      office_id,
      consultant_count,
      total_disbursement: branch_total_given_out.toFixed(2),
      branch_target: "420000",
      normalized_score: normalized_score.toFixed(2),
      weight: "25%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//Province
app.get('/volume-achievement/province/:province_id', async (req, res) => {
  try {

    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_normalized_score: 0,
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // ===============================
      // GET CONSULTANTS
      // ===============================
      const [consultants] = await pool.query(`
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let branch_total_given_out = 0;
      let consultant_count = 0;

      for (const user of consultants) {

        const cycleEndDay = user.cycle_end_date
          ? parseInt(user.cycle_end_date)
          : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf('month');
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, 'month').startOf('month');
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, 'day');
        }

        const start_date = cycleDate.format('YYYY-MM-DD');
        const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT debit, credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        let given_out = 0;

        transactions.forEach(t => {

          if (t.transaction_type === 'disbursement') {
            given_out += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'reloan_payment'
          ) {
            const reloan_amount =
              (Number(t.balance_bf) || 0) -
              (Number(t.credit) || 0);

            given_out += reloan_amount;
          }

        });

        const [carryOver] = await pool.query(`
          SELECT amount
          FROM carry_overs
          WHERE user_id = ?
            AND cycle_date = ?
            AND status = 'active'
        `, [user.id, start_date]);

        const carryOverAmount = carryOver.length
          ? Number(carryOver[0].amount)
          : 0;

        given_out += carryOverAmount;

        branch_total_given_out += given_out;
        consultant_count++;
      }

      const normalized_score = (branch_total_given_out / 420000) * 100;

      province_scores.push(normalized_score);

    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, score) => sum + score, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.25;

    res.json({
      province_id,
      offices_count: province_scores.length,
      branch_target: "420000",
      average_normalized_score: province_average.toFixed(2),
      weight: "25%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//District
app.get('/volume-achievement/district/:district_id', async (req, res) => {
  try {

    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    // ===============================
    // GET OFFICES IN DISTRICT
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_normalized_score: 0,
        percentage_point: 0
      });
    }

    let district_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // ===============================
      // GET CONSULTANTS
      // ===============================
      const [consultants] = await pool.query(`
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let branch_total_given_out = 0;
      let consultant_count = 0;

      for (const user of consultants) {

        const cycleEndDay = user.cycle_end_date
          ? parseInt(user.cycle_end_date)
          : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf('month');
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, 'month').startOf('month');
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, 'day');
        }

        const start_date = cycleDate.format('YYYY-MM-DD');
        const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT debit, credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        let given_out = 0;

        transactions.forEach(t => {

          if (t.transaction_type === 'disbursement') {
            given_out += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'reloan_payment'
          ) {
            const reloan_amount =
              (Number(t.balance_bf) || 0) -
              (Number(t.credit) || 0);

            given_out += reloan_amount;
          }

        });

        const [carryOver] = await pool.query(`
          SELECT amount
          FROM carry_overs
          WHERE user_id = ?
            AND cycle_date = ?
            AND status = 'active'
        `, [user.id, start_date]);

        const carryOverAmount = carryOver.length
          ? Number(carryOver[0].amount)
          : 0;

        given_out += carryOverAmount;

        branch_total_given_out += given_out;
        consultant_count++;
      }

      const normalized_score = (branch_total_given_out / 420000) * 100;

      district_scores.push(normalized_score);

    }

    // ===============================
    // DISTRICT AVERAGE
    // ===============================
    const district_average =
      district_scores.reduce((sum, score) => sum + score, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.25;

    res.json({
      district_id,
      offices_count: district_scores.length,
      branch_target: "420000",
      average_normalized_score: district_average.toFixed(2),
      weight: "25%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//porfolio quality

app.get('/portfolio-quality/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    // ===============================
    // 1️⃣ GET ACTIVE LOANS FOR OFFICE
    // ===============================
    const [loans] = await pool.query(`
      SELECT 
        l.id,
        l.principal,
        l.first_repayment_date
      FROM loans l
      JOIN users u ON u.id = l.loan_officer_id
      WHERE u.office_id = ?
      AND l.status = 'disbursed'
    `, [office_id]);

    let total_outstanding = 0;
    let overdue_outstanding = 0;

    const today = new Date();

    for (let loan of loans) {

      // ===============================
      // 2️⃣ GET TOTAL REPAYMENTS
      // ===============================
      const [repayments] = await pool.query(`
        SELECT SUM(credit) as total_repaid
        FROM loan_transactions
        WHERE loan_id = ?
        AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
      `, [loan.id]);

      const total_repaid = Number(repayments[0].total_repaid) || 0;

      const outstanding = loan.principal - total_repaid;

      if (outstanding > 0) {
        total_outstanding += outstanding;

        // ===============================
        // 3️⃣ CHECK IF >30 DAYS OVERDUE
        // ===============================
        const dueDate = new Date(loan.first_repayment_date);
        const diffTime = today - dueDate;
        const diffDays = diffTime / (1000 * 60 * 60 * 24);

        if (diffDays > 30) {
          overdue_outstanding += outstanding;
        }
      }
    }

    if (total_outstanding === 0) {
      return res.json({
        office_id,
        message: "No outstanding loans",
        score: "100%",
        percentage_point: 35
      });
    }

    // ===============================
    // 4️⃣ PAR CALCULATION
    // ===============================
    const PAR = overdue_outstanding / total_outstanding;

    // ===============================
    // 5️⃣ SCORE CALCULATION
    // ===============================
    let score = 100;

    if (PAR > 0.08) {
      const excess = PAR - 0.08;
      score = 100 - (excess * 5 * 100); 
      // multiply by 100 because PAR is decimal (e.g. 0.10 = 10%)
    }

    if (score < 0) score = 0;

    // ===============================
    // 6️⃣ PP (35% Weight)
    // ===============================
    const percentage_point = score * 0.35;

    return res.json({
      office_id,
      total_outstanding: total_outstanding.toFixed(2),
      overdue_outstanding: overdue_outstanding.toFixed(2),
      PAR: (PAR * 100).toFixed(2) + "%",
      score: score.toFixed(2) + "%",
      weight: "35%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province
app.get('/portfolio-quality/province/:province_id', async (req, res) => {
  try {

    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: 0,
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // 1️⃣ GET ACTIVE LOANS
      const [loans] = await pool.query(`
        SELECT 
          l.id,
          l.principal,
          l.first_repayment_date
        FROM loans l
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
        AND l.status = 'disbursed'
      `, [office_id]);

      let total_outstanding = 0;
      let overdue_outstanding = 0;

      const today = new Date();

      for (let loan of loans) {

        // 2️⃣ GET TOTAL REPAYMENTS
        const [repayments] = await pool.query(`
          SELECT SUM(credit) as total_repaid
          FROM loan_transactions
          WHERE loan_id = ?
          AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        `, [loan.id]);

        const total_repaid = Number(repayments[0].total_repaid) || 0;

        const outstanding = loan.principal - total_repaid;

        if (outstanding > 0) {

          total_outstanding += outstanding;

          // 3️⃣ CHECK IF >30 DAYS OVERDUE
          const dueDate = new Date(loan.first_repayment_date);
          const diffTime = today - dueDate;
          const diffDays = diffTime / (1000 * 60 * 60 * 24);

          if (diffDays > 30) {
            overdue_outstanding += outstanding;
          }
        }
      }

      if (total_outstanding === 0) {
        province_scores.push(100);
        continue;
      }

      // 4️⃣ PAR CALCULATION
      const PAR = overdue_outstanding / total_outstanding;

      // 5️⃣ SCORE CALCULATION
      let score = 100;

      if (PAR > 0.08) {
        const excess = PAR - 0.08;
        score = 100 - (excess * 5 * 100);
      }

      if (score < 0) score = 0;

      province_scores.push(score);

    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, score) => sum + score, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.35;

    res.json({
      province_id,
      offices_count: province_scores.length,
      average_score: province_average.toFixed(2) + "%",
      weight: "35%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/portfolio-quality/district/:district_id', async (req, res) => {
  try {

    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    // ===============================
    // GET OFFICES IN DISTRICT
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: 0,
        percentage_point: 0
      });
    }

    let district_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // 1️⃣ GET ACTIVE LOANS
      const [loans] = await pool.query(`
        SELECT 
          l.id,
          l.principal,
          l.first_repayment_date
        FROM loans l
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
        AND l.status = 'disbursed'
      `, [office_id]);

      let total_outstanding = 0;
      let overdue_outstanding = 0;

      const today = new Date();

      for (let loan of loans) {

        // 2️⃣ GET TOTAL REPAYMENTS
        const [repayments] = await pool.query(`
          SELECT SUM(credit) as total_repaid
          FROM loan_transactions
          WHERE loan_id = ?
          AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        `, [loan.id]);

        const total_repaid = Number(repayments[0].total_repaid) || 0;

        const outstanding = loan.principal - total_repaid;

        if (outstanding > 0) {

          total_outstanding += outstanding;

          // 3️⃣ CHECK IF >30 DAYS OVERDUE
          const dueDate = new Date(loan.first_repayment_date);
          const diffTime = today - dueDate;
          const diffDays = diffTime / (1000 * 60 * 60 * 24);

          if (diffDays > 30) {
            overdue_outstanding += outstanding;
          }
        }
      }

      if (total_outstanding === 0) {
        district_scores.push(100);
        continue;
      }

      // 4️⃣ PAR CALCULATION
      const PAR = overdue_outstanding / total_outstanding;

      // 5️⃣ SCORE CALCULATION
      let score = 100;

      if (PAR > 0.08) {
        const excess = PAR - 0.08;
        score = 100 - (excess * 5 * 100);
      }

      if (score < 0) score = 0;

      district_scores.push(score);

    }

    // ===============================
    // DISTRICT AVERAGE
    // ===============================
    const district_average =
      district_scores.reduce((sum, score) => sum + score, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.35;

    res.json({
      district_id,
      offices_count: district_scores.length,
      average_score: district_average.toFixed(2) + "%",
      weight: "35%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//Collection Effieciency

app.get('/collection-efficiency/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const [consultants] = await pool.query(`
      SELECT 
        u.id,
        cd.cycle_end_date
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        total_collections: 0,
        benchmark: "71.64%",
        weight: "30%",
        percentage_point: 0
      });
    }

    let total_outstanding = 0;
    let branch_total_collections = 0;

    for (const user of consultants) {

      const cycleEndDay = user.cycle_end_date
        ? parseInt(user.cycle_end_date)
        : 24;

      const today = dayjs();

      let currentMonth = dayjs().startOf('month');
      let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
      let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

      if (today.isBefore(cycleDate)) {
        let prevMonth = dayjs().subtract(1, 'month').startOf('month');
        cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
        cycleDate = prevMonth.date(cycleDay).add(1, 'day');
      }

      const start_date = cycleDate.format('YYYY-MM-DD');
      const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

      const [loans] = await pool.query(
        `SELECT id, principal FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      for (let loan of loans) {

        const principal = Number(loan.principal) || 0;
        const outstanding = (principal * 0.4) + principal;

        total_outstanding += outstanding;
      }

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT credit, transaction_type, payment_apply_to, balance_bf
        FROM loan_transactions
        WHERE loan_id IN (?)
          AND date >= ?
          AND date <= ?
      `, [loanIds, start_date, end_date]);

      let total_collected = 0;

      transactions.forEach(t => {

        if (t.transaction_type === 'repayment') {

          if (t.payment_apply_to === 'reloan_payment') {
            total_collected += Number(t.balance_bf) || 0;
          }

          if (['full_payment', 'part_payment'].includes(t.payment_apply_to)) {
            total_collected += Number(t.credit) || 0;
          }

        }

      });

      branch_total_collections += total_collected;
    }

    // ===============================
    // APPLY FORMULA
    // ===============================

    const collections_rate = total_outstanding > 0
      ? (branch_total_collections / total_outstanding) * 100
      : 0;

    let score = (collections_rate / 71.64) * 100;

    if (score > 100) {
      score = 100;
    }

    const percentage_point = score * 0.30;

    return res.json({
      office_id,
      consultant_count: consultants.length,
      total_collections: branch_total_collections.toFixed(2),
      benchmark: "71.64%",
      weight: "30%",
      outstanding: total_outstanding.toFixed(2),
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


app.get('/vetting-compliance-rate/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    // ===============================
    // 1️⃣ GET ALL LOANS IN OFFICE
    // ===============================
    const [loans] = await pool.query(`
      SELECT id, client_id, vetted_by, verified_by
      FROM loans
      WHERE office_id = ?
    `, [office_id]);

    const total_loans = loans.length;

    if (total_loans === 0) {
      return res.json({
        office_id,
        total_loans: 0,
        fully_documented_loans: 0,
        compliance_rate: "0%",
        score: "0%",
        percentage_point: 0
      });
    }

    let fully_documented_loans = 0;

    // ===============================
    // 2️⃣ CHECK DOCUMENTATION
    // ===============================
    for (const loan of loans) {

      const client_id = loan.client_id;

      // client identification
      const [identification] = await pool.query(`
        SELECT id
        FROM client_identifications
        WHERE client_id = ?
        LIMIT 1
      `, [client_id]);

      // client picture
      const [client] = await pool.query(`
        SELECT picture
        FROM clients
        WHERE id = ?
        LIMIT 1
      `, [client_id]);

      // client documents
      const [documents] = await pool.query(`
        SELECT id
        FROM documents
        WHERE record_id = ?
        LIMIT 1
      `, [client_id]);

      // next of kin
      const [next_of_kin] = await pool.query(`
        SELECT id
        FROM client_next_of_kin
        WHERE client_id = ?
        LIMIT 1
      `, [client_id]);

      const hasIdentification = identification.length > 0;
      const hasPicture = client.length && client[0].picture;
      const hasDocuments = documents.length > 0;
      const hasNextOfKin = next_of_kin.length > 0;
      const vetted = loan.vetted_by !== null;
      const verified = loan.verified_by !== null;

      if (
        hasIdentification &&
        hasPicture &&
        hasDocuments &&
        hasNextOfKin &&
        vetted &&
        verified
      ) {
        fully_documented_loans++;
      }

    }

    // ===============================
    // 3️⃣ COMPLIANCE RATE
    // ===============================
    const compliance_rate = fully_documented_loans / total_loans;
    const compliance_percent = compliance_rate * 100;

    // ===============================
    // 4️⃣ SCORE
    // ===============================
    let score = 0;

    if (compliance_percent >= 80) {
      score = compliance_percent;
    }

    // ===============================
    // 5️⃣ PP
    // ===============================
    const percentage_point = score * 0.10;

    return res.json({
      office_id,
      total_loans,
      fully_documented_loans,
      compliance_rate: compliance_percent.toFixed(2) + "%",
      score: score.toFixed(2) + "%",
      weight: "10%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


app.get('/vetting-compliance-rate/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    const [rows] = await pool.query(`
      SELECT 
        x.office_id,
        x.total_loans,
        x.fully_documented_loans,
        CASE
          WHEN x.total_loans = 0 THEN 0
          WHEN (x.fully_documented_loans / x.total_loans) * 100 >= 80
            THEN (x.fully_documented_loans / x.total_loans) * 100
          ELSE 0
        END AS office_score
      FROM (
        SELECT 
          l.office_id,
          COUNT(DISTINCT l.id) AS total_loans,
          COUNT(DISTINCT CASE
            WHEN ci.client_id IS NOT NULL
              AND c.picture IS NOT NULL
              AND c.picture <> ''
              AND d.record_id IS NOT NULL
              AND nk.client_id IS NOT NULL
              AND l.vetted_by IS NOT NULL
              AND l.verified_by IS NOT NULL
            THEN l.id
          END) AS fully_documented_loans
        FROM loans l
        INNER JOIN offices o 
          ON o.id = l.office_id
        LEFT JOIN client_identifications ci 
          ON ci.client_id = l.client_id
        LEFT JOIN clients c 
          ON c.id = l.client_id
        LEFT JOIN documents d 
          ON d.record_id = l.client_id
        LEFT JOIN client_next_of_kin nk 
          ON nk.client_id = l.client_id
        WHERE o.province_id = ?
        GROUP BY l.office_id
      ) x
    `, [province_id]);

    if (!rows.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: "0%",
        weight: "10%",
        percentage_point: 0
      });
    }

    const offices_count = rows.length;
    const average_score =
      rows.reduce((sum, row) => sum + (Number(row.office_score) || 0), 0) / offices_count;

    const percentage_point = average_score * 0.10;

    return res.json({
      province_id,
      offices_count,
      average_score: average_score.toFixed(2) + "%",
      weight: "10%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/vetting-compliance-rate/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [rows] = await pool.query(`
      SELECT 
        x.office_id,
        x.total_loans,
        x.fully_documented_loans,
        CASE
          WHEN x.total_loans = 0 THEN 0
          WHEN (x.fully_documented_loans / x.total_loans) * 100 >= 80
            THEN (x.fully_documented_loans / x.total_loans) * 100
          ELSE 0
        END AS office_score
      FROM (
        SELECT 
          l.office_id,
          COUNT(DISTINCT l.id) AS total_loans,
          COUNT(DISTINCT CASE
            WHEN ci.client_id IS NOT NULL
              AND c.picture IS NOT NULL
              AND c.picture <> ''
              AND d.record_id IS NOT NULL
              AND nk.client_id IS NOT NULL
              AND l.vetted_by IS NOT NULL
              AND l.verified_by IS NOT NULL
            THEN l.id
          END) AS fully_documented_loans
        FROM loans l
        INNER JOIN offices o 
          ON o.id = l.office_id
        LEFT JOIN client_identifications ci 
          ON ci.client_id = l.client_id
        LEFT JOIN clients c 
          ON c.id = l.client_id
        LEFT JOIN documents d 
          ON d.record_id = l.client_id
        LEFT JOIN client_next_of_kin nk 
          ON nk.client_id = l.client_id
        WHERE o.district_id = ?
        GROUP BY l.office_id
      ) x
    `, [district_id]);

    if (!rows.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: "0%",
        weight: "10%",
        percentage_point: 0
      });
    }

    const offices_count = rows.length;
    const average_score =
      rows.reduce((sum, row) => sum + (Number(row.office_score) || 0), 0) / offices_count;

    const percentage_point = average_score * 0.10;

    return res.json({
      district_id,
      offices_count,
      average_score: average_score.toFixed(2) + "%",
      weight: "10%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province

app.get('/collection-efficiency/province/:province_id', async (req, res) => {
  try {

    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        benchmark: "71.64%",
        weight: "30%",
        average_score: 0,
        percentage_point: 0
      });
    }

    const BENCHMARK = 71.64;

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_outstanding = 0;
      let branch_total_collections = 0;

      for (const user of consultants) {

        const cycleEndDay = user.cycle_end_date
          ? parseInt(user.cycle_end_date)
          : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf('month');
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, 'month').startOf('month');
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, 'day');
        }

        const start_date = cycleDate.format('YYYY-MM-DD');
        const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

        const [loans] = await pool.query(
          `SELECT id, principal FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        for (let loan of loans) {
          const principal = Number(loan.principal) || 0;
          const outstanding = (principal * 0.4) + principal; // your formula
          total_outstanding += outstanding;
        }

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        let total_collected = 0;

        transactions.forEach(t => {

          if (t.transaction_type === 'repayment') {

            if (t.payment_apply_to === 'reloan_payment') {
              total_collected += Number(t.balance_bf) || 0;
            }

            if (['full_payment', 'part_payment'].includes(t.payment_apply_to)) {
              total_collected += Number(t.credit) || 0;
            }

          }

        });

        branch_total_collections += total_collected;
      }

      // ===============================
      // APPLY FORMULA PER OFFICE
      // ===============================
      const collections_rate = total_outstanding > 0
        ? (branch_total_collections / total_outstanding) * 100
        : 0;

      let score = (collections_rate / BENCHMARK) * 100;

      if (score > 100) score = 100;
      if (score < 0) score = 0;

      province_scores.push(score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, score) => sum + score, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.30;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      benchmark: "71.64%",
      weight: "30%",
      average_score: province_average.toFixed(2),
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district

app.get('/collection-efficiency/district/:district_id', async (req, res) => {
  try {

    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    // ===============================
    // GET OFFICES IN DISTRICT
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        benchmark: "71.64%",
        weight: "30%",
        average_score: 0,
        percentage_point: 0
      });
    }

    const BENCHMARK = 71.64;

    let district_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_outstanding = 0;
      let branch_total_collections = 0;

      for (const user of consultants) {

        const cycleEndDay = user.cycle_end_date
          ? parseInt(user.cycle_end_date)
          : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf('month');
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, 'month').startOf('month');
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, 'day');
        }

        const start_date = cycleDate.format('YYYY-MM-DD');
        const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

        const [loans] = await pool.query(
          `SELECT id, principal FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        for (let loan of loans) {
          const principal = Number(loan.principal) || 0;
          const outstanding = (principal * 0.4) + principal; // your formula
          total_outstanding += outstanding;
        }

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT credit, transaction_type, payment_apply_to, balance_bf
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        let total_collected = 0;

        transactions.forEach(t => {

          if (t.transaction_type === 'repayment') {

            if (t.payment_apply_to === 'reloan_payment') {
              total_collected += Number(t.balance_bf) || 0;
            }

            if (['full_payment', 'part_payment'].includes(t.payment_apply_to)) {
              total_collected += Number(t.credit) || 0;
            }

          }

        });

        branch_total_collections += total_collected;
      }

      // ===============================
      // APPLY FORMULA PER OFFICE
      // ===============================
      const collections_rate = total_outstanding > 0
        ? (branch_total_collections / total_outstanding) * 100
        : 0;

      let score = (collections_rate / BENCHMARK) * 100;

      if (score > 100) score = 100;
      if (score < 0) score = 0;

      district_scores.push(score);
    }

    // ===============================
    // DISTRICT AVERAGE
    // ===============================
    const district_average =
      district_scores.reduce((sum, score) => sum + score, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.30;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      benchmark: "71.64%",
      weight: "30%",
      average_score: district_average.toFixed(2),
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});



// LOAN PRODUCTS & INTEREST RATES INDEX (LPIRI)

// Yield Achievement
app.get('/yield-achievement/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const [consultants] = await pool.query(`
      SELECT 
        u.id,
        cd.cycle_end_date
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        total_principal_disbursed: 0,
        total_interest_earned: 0,
        effective_interest_rate: 0,
        percentage_point: 0
      });
    }

    let total_principal_disbursed = 0;
    let total_collected = 0;

    for (const user of consultants) {

      const cycleEndDay = user.cycle_end_date
        ? parseInt(user.cycle_end_date)
        : 24;

      const today = dayjs();

      let currentMonth = dayjs().startOf('month');
      let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
      let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

      if (today.isBefore(cycleDate)) {
        let prevMonth = dayjs().subtract(1, 'month').startOf('month');
        cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
        cycleDate = prevMonth.date(cycleDay).add(1, 'day');
      }

      const start_date = cycleDate.format('YYYY-MM-DD');
      const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

      const [loans] = await pool.query(
        `SELECT id FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT debit, credit, transaction_type, payment_apply_to
        FROM loan_transactions
        WHERE loan_id IN (?)
          AND date >= ?
          AND date <= ?
      `, [loanIds, start_date, end_date]);

      transactions.forEach(t => {

        // Principal Disbursed
        if (t.transaction_type === 'disbursement') {
          total_principal_disbursed += Number(t.debit) || 0;
        }

        // Collections (repayments)
        if (
          t.transaction_type === 'repayment' &&
          ['full_payment', 'part_payment', 'reloan_payment'].includes(t.payment_apply_to)
        ) {
          total_collected += Number(t.credit) || 0;
        }

      });

    }

    // ===============================
    // CALCULATE INTEREST
    // ===============================

    const total_interest_earned =
      total_collected - total_principal_disbursed;

    const effective_interest_rate =
      total_principal_disbursed > 0
        ? total_interest_earned / total_principal_disbursed
        : 0;

    // ===============================
    // APPLY TARGET FORMULA
    // ===============================

    const score = effective_interest_rate / 0.382;

    const percentage_point = score * 0.35;

    return res.json({
      office_id,
      consultant_count: consultants.length,
      total_principal_disbursed: total_principal_disbursed.toFixed(2),
      total_interest_earned: total_interest_earned.toFixed(2),
      effective_interest_rate: (effective_interest_rate * 100).toFixed(2) + "%",
      target: "38.2%",
      weight: "35%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province

app.get('/yield-achievement/province/:province_id', async (req, res) => {
  try {

    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        target: "38.2%",
        weight: "35%",
        average_score: 0,
        percentage_point: 0
      });
    }

    const TARGET = 0.382;

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_principal_disbursed = 0;
      let total_collected = 0;

      for (const user of consultants) {

        const cycleEndDay = user.cycle_end_date
          ? parseInt(user.cycle_end_date)
          : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf('month');
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, 'month').startOf('month');
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, 'day');
        }

        const start_date = cycleDate.format('YYYY-MM-DD');
        const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT debit, credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        transactions.forEach(t => {

          // Principal Disbursed
          if (t.transaction_type === 'disbursement') {
            total_principal_disbursed += Number(t.debit) || 0;
          }

          // Collections (repayments)
          if (
            t.transaction_type === 'repayment' &&
            ['full_payment', 'part_payment', 'reloan_payment'].includes(t.payment_apply_to)
          ) {
            total_collected += Number(t.credit) || 0;
          }

        });

      }

      // ===============================
      // CALCULATE INTEREST
      // ===============================
      const total_interest_earned =
        total_collected - total_principal_disbursed;

      const effective_interest_rate =
        total_principal_disbursed > 0
          ? total_interest_earned / total_principal_disbursed
          : 0;

      // ===============================
      // APPLY TARGET FORMULA (PER OFFICE)
      // ===============================
      const score = TARGET > 0 ? (effective_interest_rate / TARGET) * 100 : 0; // percent score
      const capped_score = score > 100 ? 100 : (score < 0 ? 0 : score);

      province_scores.push(capped_score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.35;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      target: "38.2%",
      weight: "35%",
      average_score: province_average.toFixed(2) + "%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/yield-achievement/district/:district_id', async (req, res) => {
  try {

    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    // ===============================
    // GET OFFICES IN DISTRICT
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        target: "38.2%",
        weight: "35%",
        average_score: 0,
        percentage_point: 0
      });
    }

    const TARGET = 0.382;

    let district_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT 
          u.id,
          cd.cycle_end_date
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        LEFT JOIN cycle_dates cd ON cd.loan_officer_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_principal_disbursed = 0;
      let total_collected = 0;

      for (const user of consultants) {

        const cycleEndDay = user.cycle_end_date
          ? parseInt(user.cycle_end_date)
          : 24;

        const today = dayjs();

        let currentMonth = dayjs().startOf('month');
        let cycleDay = Math.min(cycleEndDay, currentMonth.daysInMonth());
        let cycleDate = currentMonth.date(cycleDay).add(1, 'day');

        if (today.isBefore(cycleDate)) {
          let prevMonth = dayjs().subtract(1, 'month').startOf('month');
          cycleDay = Math.min(cycleEndDay, prevMonth.daysInMonth());
          cycleDate = prevMonth.date(cycleDay).add(1, 'day');
        }

        const start_date = cycleDate.format('YYYY-MM-DD');
        const end_date = cycleDate.add(1, 'month').subtract(1, 'day').format('YYYY-MM-DD');

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT debit, credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        transactions.forEach(t => {

          // Principal Disbursed
          if (t.transaction_type === 'disbursement') {
            total_principal_disbursed += Number(t.debit) || 0;
          }

          // Collections (repayments)
          if (
            t.transaction_type === 'repayment' &&
            ['full_payment', 'part_payment', 'reloan_payment'].includes(t.payment_apply_to)
          ) {
            total_collected += Number(t.credit) || 0;
          }

        });

      }

      // ===============================
      // CALCULATE INTEREST
      // ===============================
      const total_interest_earned =
        total_collected - total_principal_disbursed;

      const effective_interest_rate =
        total_principal_disbursed > 0
          ? total_interest_earned / total_principal_disbursed
          : 0;

      // ===============================
      // APPLY TARGET FORMULA (PER OFFICE)
      // ===============================
      const score = TARGET > 0 ? (effective_interest_rate / TARGET) * 100 : 0; // percent score
      const capped_score = score > 100 ? 100 : (score < 0 ? 0 : score);

      district_scores.push(capped_score);
    }

    // ===============================
    // DISTRICT AVERAGE
    // ===============================
    const district_average =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.35;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      target: "38.2%",
      weight: "35%",
      average_score: district_average.toFixed(2) + "%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//Product Diversification
app.get('/product-diversification/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    // ===============================
    // Get all clients in the branch
    // ===============================
    const [clients] = await pool.query(`
      SELECT working_place
      FROM clients
      WHERE office_id = ?
    `, [office_id]);

    const total_clients = clients.length;

    if (total_clients === 0) {
      return res.json({
        office_id,
        total_clients: 0,
        HHI: 0,
        weight: "25%",
        percentage_point: 0
      });
    }

    // ===============================
    // Group by working_place and calculate HHI
    // ===============================

    const workingPlaceCounts = {};

    clients.forEach(client => {
      const place = client.working_place || 'Unknown';
      if (!workingPlaceCounts[place]) {
        workingPlaceCounts[place] = 0;
      }
      workingPlaceCounts[place]++;
    });

    // HHI = sum of (share)^2
    let hhi = 0;

    Object.values(workingPlaceCounts).forEach(count => {
      const share = count / total_clients;
      hhi += share * share;
    });

    // PP = HHI * 25%
    const percentage_point = hhi * 0.25;

    return res.json({
      office_id,
      total_clients,
      HHI: hhi.toFixed(4),
      weight: "25%",
      percentage_point: percentage_point.toFixed(4)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//province

app.get('/product-diversification/province/:province_id', async (req, res) => {
  try {

    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_HHI: 0,
        weight: "25%",
        percentage_point: 0
      });
    }

    let province_hhis = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // ===============================
      // GET CLIENTS IN OFFICE
      // ===============================
      const [clients] = await pool.query(`
        SELECT working_place
        FROM clients
        WHERE office_id = ?
      `, [office_id]);

      const total_clients = clients.length;

      if (total_clients === 0) continue;

      const workingPlaceCounts = {};

      clients.forEach(client => {
        const place = client.working_place || 'Unknown';
        workingPlaceCounts[place] = (workingPlaceCounts[place] || 0) + 1;
      });

      // HHI = sum of (share)^2
      let hhi = 0;

      Object.values(workingPlaceCounts).forEach(count => {
        const share = count / total_clients;
        hhi += share * share;
      });

      province_hhis.push(hhi);
    }

    // ===============================
    // PROVINCE AVERAGE HHI
    // ===============================
    const avg_hhi =
      province_hhis.reduce((sum, h) => sum + h, 0) /
      (province_hhis.length || 1);

    const percentage_point = avg_hhi * 0.25;

    return res.json({
      province_id,
      offices_count: province_hhis.length,
      average_HHI: avg_hhi.toFixed(4),
      weight: "25%",
      percentage_point: percentage_point.toFixed(4)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/product-diversification/district/:district_id', async (req, res) => {
  try {

    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_HHI: 0,
        weight: "25%",
        percentage_point: 0
      });
    }

    let district_hhis = [];

    for (const office of offices) {

      const office_id = office.id;

      const [clients] = await pool.query(`
        SELECT working_place
        FROM clients
        WHERE office_id = ?
      `, [office_id]);

      const total_clients = clients.length;

      if (total_clients === 0) continue;

      const workingPlaceCounts = {};

      clients.forEach(client => {
        const place = client.working_place || 'Unknown';
        workingPlaceCounts[place] = (workingPlaceCounts[place] || 0) + 1;
      });

      let hhi = 0;

      Object.values(workingPlaceCounts).forEach(count => {
        const share = count / total_clients;
        hhi += share * share;
      });

      district_hhis.push(hhi);
    }

    const avg_hhi =
      district_hhis.reduce((sum, h) => sum + h, 0) /
      (district_hhis.length || 1);

    const percentage_point = avg_hhi * 0.25;

    return res.json({
      district_id,
      offices_count: district_hhis.length,
      average_HHI: avg_hhi.toFixed(4),
      weight: "25%",
      percentage_point: percentage_point.toFixed(4)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

// Product Risk Score
app.get('/product-risk-score/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const [consultants] = await pool.query(`
      SELECT u.id
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        total_disbursed: 0,
        total_defaulted: 0,
        defaulted_rate: 0,
        weight: "30%",
        percentage_point: 0
      });
    }

    let total_disbursed = 0;
    let total_defaulted = 0;
    const today = dayjs();

    for (const user of consultants) {
      const [loans] = await pool.query(
        `SELECT id, created_date FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT loan_id, debit, credit, transaction_type, payment_apply_to
        FROM loan_transactions
        WHERE loan_id IN (?)
      `, [loanIds]);

      // Map loan_id -> has_full_payment
      const loanPaymentsMap = {};
      const loanDisbursementMap = {};

      loans.forEach(l => {
        loanPaymentsMap[l.id] = false;
        loanDisbursementMap[l.id] = 0;
      });

      transactions.forEach(t => {
        if (t.transaction_type === 'disbursement') {
          loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
        }
        if (
          t.transaction_type === 'repayment' &&
          t.payment_apply_to === 'full_payment'
        ) {
          loanPaymentsMap[t.loan_id] = true;
        }
      });

      // Sum total disbursed
      total_disbursed += Object.values(loanDisbursementMap).reduce((a,b) => a+b, 0);

      // Identify defaulted loans (no full payment, >1 month old)
      loans.forEach(l => {
        const loanDate = dayjs(l.created_date);
        if (!loanPaymentsMap[l.id] && today.diff(loanDate, 'month') > 0) {
          total_defaulted += loanDisbursementMap[l.id];
        }
      });
    }

    // ===============================
    // Calculate Default Rate & PP
    // ===============================
    const defaulted_rate = total_disbursed > 0 ? total_defaulted / total_disbursed : 0;

    const score = defaulted_rate / 0.2836;

    const percentage_point = score * 0.30;

    return res.json({
      office_id,
      consultant_count: consultants.length,
      total_disbursed: total_disbursed.toFixed(2),
      total_defaulted: total_defaulted.toFixed(2),
      defaulted_rate: (defaulted_rate*100).toFixed(2) + "%",
      weight: "30%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province
app.get('/product-risk-score/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: 0,
        weight: "30%",
        percentage_point: 0
      });
    }

    const TARGET_DEFAULT_RATE = 0.2836; // your benchmark
    const today = dayjs();

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let total_defaulted = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id, created_date FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT loan_id, debit, credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        // Map loan_id -> has_full_payment
        const loanPaymentsMap = {};
        const loanDisbursementMap = {};

        loans.forEach(l => {
          loanPaymentsMap[l.id] = false;
          loanDisbursementMap[l.id] = 0;
        });

        transactions.forEach(t => {
          if (t.transaction_type === 'disbursement') {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }
          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'full_payment'
          ) {
            loanPaymentsMap[t.loan_id] = true;
          }
        });

        // Sum total disbursed
        total_disbursed += Object.values(loanDisbursementMap).reduce((a, b) => a + b, 0);

        // Identify defaulted loans (no full payment, >1 month old)
        loans.forEach(l => {
          const loanDate = dayjs(l.created_date);
          if (!loanPaymentsMap[l.id] && today.diff(loanDate, 'month') > 0) {
            total_defaulted += loanDisbursementMap[l.id];
          }
        });

      }

      const defaulted_rate = total_disbursed > 0
        ? total_defaulted / total_disbursed
        : 0;

      // same as your logic
      const score_ratio = TARGET_DEFAULT_RATE > 0
        ? (defaulted_rate / TARGET_DEFAULT_RATE)
        : 0;

      province_scores.push(score_ratio);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const avg_score_ratio =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    const percentage_point = avg_score_ratio * 0.30;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      average_score: avg_score_ratio.toFixed(4), // ratio, same style as your office endpoint's score variable
      weight: "30%",
      percentage_point: percentage_point.toFixed(4)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/product-risk-score/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: 0,
        weight: "30%",
        percentage_point: 0
      });
    }

    const TARGET_DEFAULT_RATE = 0.2836;
    const today = dayjs();

    let district_scores = [];

    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let total_defaulted = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id, created_date FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT loan_id, debit, credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        const loanPaymentsMap = {};
        const loanDisbursementMap = {};

        loans.forEach(l => {
          loanPaymentsMap[l.id] = false;
          loanDisbursementMap[l.id] = 0;
        });

        transactions.forEach(t => {
          if (t.transaction_type === 'disbursement') {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }
          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'full_payment'
          ) {
            loanPaymentsMap[t.loan_id] = true;
          }
        });

        total_disbursed += Object.values(loanDisbursementMap).reduce((a, b) => a + b, 0);

        loans.forEach(l => {
          const loanDate = dayjs(l.created_date);
          if (!loanPaymentsMap[l.id] && today.diff(loanDate, 'month') > 0) {
            total_defaulted += loanDisbursementMap[l.id];
          }
        });

      }

      const defaulted_rate = total_disbursed > 0
        ? total_defaulted / total_disbursed
        : 0;

      const score_ratio = TARGET_DEFAULT_RATE > 0
        ? (defaulted_rate / TARGET_DEFAULT_RATE)
        : 0;

      district_scores.push(score_ratio);
    }

    const avg_score_ratio =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const percentage_point = avg_score_ratio * 0.30;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      average_score: avg_score_ratio.toFixed(4),
      weight: "30%",
      percentage_point: percentage_point.toFixed(4)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//Month-1 Default Performance
app.get('/month-1-default-performance/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const [consultants] = await pool.query(`
      SELECT u.id
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        total_disbursed: 0,
        month_1_defaulted: 0,
        month_1_default_rate: 0,
        weight: "40%",
        percentage_point: 0
      });
    }

    let total_disbursed = 0;
    let month_1_defaulted = 0;
    const today = dayjs();

    for (const user of consultants) {
      const [loans] = await pool.query(
        `SELECT id, created_date,status FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT loan_id, debit, transaction_type, payment_apply_to, date
        FROM loan_transactions
        WHERE loan_id IN (?)
      `, [loanIds]);

      const loanDisbursementMap = {};
      const loanMonth1PaymentMap = {};

      loans.forEach(l => {
        loanDisbursementMap[l.id] = 0;
        loanMonth1PaymentMap[l.id] = false;
      });

      transactions.forEach(t => {
        if (t.transaction_type === 'disbursement') {
          loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
        }

        if (
          t.transaction_type === 'repayment' &&
          t.payment_apply_to === 'full_payment'
        ) {
          const loanCreated = loans.find(l => l.id === t.loan_id).created_date;
          // Check if full payment occurred within first month
          if (dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
            loanMonth1PaymentMap[t.loan_id] = true;
          }
        }
      });

      // Sum total disbursed for all loans
      total_disbursed += Object.values(loanDisbursementMap).reduce((a,b) => a+b, 0);

      // Calculate month-1 defaulted amount
     // Calculate month-1 defaulted amount
loans
  .filter(l => l.status === 'disbursed')
  .forEach(l => {
    const loanAgeInMonths = today.diff(dayjs(l.created_date), 'month');

    if (!loanMonth1PaymentMap[l.id] && loanAgeInMonths >= 1) {
      // Defaulted in month 1 → sum the disbursement
      month_1_defaulted += loanDisbursementMap[l.id];
    }
  });
    }

    const month_1_default_rate = total_disbursed > 0 ? month_1_defaulted / total_disbursed : 0;

    // ===============================
    // Calculate Score
    // ===============================
    let score = 0;
    const ratePercent = month_1_default_rate * 100;

    if (ratePercent <= 25) {
      score = 100;
    } else {
      score = 100 - ((ratePercent - 25) * 5);
      if (score < 0) score = 0;
    }

    const percentage_point = score * 0.40;

    return res.json({
      office_id,
      consultant_count: consultants.length,
      total_disbursed: total_disbursed.toFixed(2),
      month_1_defaulted: month_1_defaulted.toFixed(2),
      month_1_default_rate: (month_1_default_rate*100).toFixed(2) + "%",
      weight: "40%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province
// Month-1 Default Performance - Province Average
app.get('/month-1-default-performance/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: 0,
        weight: "40%",
        percentage_point: 0
      });
    }

    const today = dayjs();
    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let month_1_defaulted = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id, created_date, status FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT loan_id, debit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        const loanDisbursementMap = {};
        const loanMonth1PaymentMap = {};

        loans.forEach(l => {
          loanDisbursementMap[l.id] = 0;
          loanMonth1PaymentMap[l.id] = false;
        });

        transactions.forEach(t => {
          if (t.transaction_type === 'disbursement') {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'full_payment'
          ) {
            const loanCreated = loans.find(l => l.id === t.loan_id)?.created_date;

            // Only mark as paid-in-month-1 if created_date exists and payment is within first month
            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        // Sum total disbursed for all loans
        total_disbursed += Object.values(loanDisbursementMap).reduce((a, b) => a + b, 0);

        // Calculate month-1 defaulted amount (only disbursed loans)
        loans
          .filter(l => l.status === 'disbursed')
          .forEach(l => {
            const loanAgeInMonths = today.diff(dayjs(l.created_date), 'month');

            if (!loanMonth1PaymentMap[l.id] && loanAgeInMonths >= 1) {
              month_1_defaulted += loanDisbursementMap[l.id];
            }
          });

      }

      const month_1_default_rate = total_disbursed > 0
        ? month_1_defaulted / total_disbursed
        : 0;

      // ===============================
      // Calculate Score (same as yours)
      // ===============================
      let score = 0;
      const ratePercent = month_1_default_rate * 100;

      if (ratePercent <= 25) {
        score = 100;
      } else {
        score = 100 - ((ratePercent - 25) * 5);
        if (score < 0) score = 0;
      }

      province_scores.push(score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.40;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      average_score: province_average.toFixed(2) + "%",
      weight: "40%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/month-1-default-performance/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: 0,
        weight: "40%",
        percentage_point: 0
      });
    }

    const today = dayjs();
    let district_scores = [];

    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let month_1_defaulted = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id, created_date, status FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT loan_id, debit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        const loanDisbursementMap = {};
        const loanMonth1PaymentMap = {};

        loans.forEach(l => {
          loanDisbursementMap[l.id] = 0;
          loanMonth1PaymentMap[l.id] = false;
        });

        transactions.forEach(t => {
          if (t.transaction_type === 'disbursement') {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'full_payment'
          ) {
            const loanCreated = loans.find(l => l.id === t.loan_id)?.created_date;

            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        total_disbursed += Object.values(loanDisbursementMap).reduce((a, b) => a + b, 0);

        loans
          .filter(l => l.status === 'disbursed')
          .forEach(l => {
            const loanAgeInMonths = today.diff(dayjs(l.created_date), 'month');

            if (!loanMonth1PaymentMap[l.id] && loanAgeInMonths >= 1) {
              month_1_defaulted += loanDisbursementMap[l.id];
            }
          });

      }

      const month_1_default_rate = total_disbursed > 0
        ? month_1_defaulted / total_disbursed
        : 0;

      let score = 0;
      const ratePercent = month_1_default_rate * 100;

      if (ratePercent <= 25) {
        score = 100;
      } else {
        score = 100 - ((ratePercent - 25) * 5);
        if (score < 0) score = 0;
      }

      district_scores.push(score);
    }

    const district_average =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.40;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      average_score: district_average.toFixed(2) + "%",
      weight: "40%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//3-Month Recovery Achievement
app.get('/3-month-recovery-achievement/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const [consultants] = await pool.query(`
      SELECT u.id
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        month_1_defaulted: 0,
        recovered_3_months: 0,
        recovery_rate_3_months: 0,
        weight: "30%",
        percentage_point: 0
      });
    }

    let month_1_defaulted = 0;
    let recovered_3_months = 0;
    const today = dayjs();

    for (const user of consultants) {
      const [loans] = await pool.query(
        `SELECT id, created_date,status FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT loan_id, debit, credit, transaction_type, payment_apply_to, date
        FROM loan_transactions
        WHERE loan_id IN (?)
      `, [loanIds]);

      // Map loan_id -> disbursement sum & month1 full payment
      const loanDisbursementMap = {};
      const loanMonth1PaymentMap = {};

      loans.forEach(l => {
        loanDisbursementMap[l.id] = 0;
        loanMonth1PaymentMap[l.id] = false;
      });

      transactions.forEach(t => {
        if (t.transaction_type === 'disbursement') {
          loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
        }

        if (
          t.transaction_type === 'repayment' &&
          t.payment_apply_to === 'full_payment'
        ) {
          const loanCreated = loans.find(l => l.id === t.loan_id).created_date;
          // Check if full payment occurred within first month
          if (dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
            loanMonth1PaymentMap[t.loan_id] = true;
          }
        }
      });

      // Identify month-1 defaulted loans
   const month1DefaultedLoans = loans.filter(l => {
  const loanAgeInMonths = today.diff(dayjs(l.created_date), 'month');
  return l.status === 'disbursed' && !loanMonth1PaymentMap[l.id] && loanAgeInMonths >= 1;
});

      // Sum month-1 defaulted amount
      month1DefaultedLoans.forEach(l => {
        month_1_defaulted += loanDisbursementMap[l.id];
      });

      // Find recovery within 3 months
      month1DefaultedLoans.forEach(l => {
        transactions.forEach(t => {
          if (
            t.loan_id === l.id &&
           t.transaction_type === 'repayment' &&
['full_payment', 'part_payment', 'reloan_payment'].includes(t.payment_apply_to)
          ) {
            const loanCreated = dayjs(l.created_date);
            const paymentDate = dayjs(t.date);
            const monthsDiff = paymentDate.diff(loanCreated, 'month', true);
            if (monthsDiff <= 3) {
              recovered_3_months += Number(t.credit) || 0;
            }
          }
        });
      });

    }

    const recovery_rate_3_months = month_1_defaulted > 0
      ? recovered_3_months / month_1_defaulted
      : 0;

    let score = (recovery_rate_3_months / 0.5605) * 100;
    if (score > 100) score = 100;

    const percentage_point = score * 0.30;

    return res.json({
      office_id,
      consultant_count: consultants.length,
      month_1_defaulted: month_1_defaulted.toFixed(2),
      recovered_3_months: recovered_3_months.toFixed(2),
      recovery_rate_3_months: (recovery_rate_3_months*100).toFixed(2) + "%",
      weight: "30%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province
app.get('/3-month-recovery-achievement/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        benchmark: "56.05%",
        weight: "30%",
        average_score: 0,
        percentage_point: 0
      });
    }

    const today = dayjs();
    const BENCHMARK = 0.5605;

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let month_1_defaulted = 0;
      let recovered_3_months = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id, created_date, status FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT loan_id, debit, credit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        // Map loan_id -> disbursement sum & month1 full payment
        const loanDisbursementMap = {};
        const loanMonth1PaymentMap = {};

        loans.forEach(l => {
          loanDisbursementMap[l.id] = 0;
          loanMonth1PaymentMap[l.id] = false;
        });

        transactions.forEach(t => {

          if (t.transaction_type === 'disbursement') {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'full_payment'
          ) {
            const loanCreated = loans.find(l => l.id === t.loan_id)?.created_date;

            // Check if full payment occurred within first month
            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        // Identify month-1 defaulted loans (your logic)
        const month1DefaultedLoans = loans.filter(l => {
          const loanAgeInMonths = today.diff(dayjs(l.created_date), 'month');
          return l.status === 'disbursed' && !loanMonth1PaymentMap[l.id] && loanAgeInMonths >= 1;
        });

        // Sum month-1 defaulted amount
        month1DefaultedLoans.forEach(l => {
          month_1_defaulted += loanDisbursementMap[l.id];
        });

        // Recovery within 3 months (your logic)
        month1DefaultedLoans.forEach(l => {
          transactions.forEach(t => {
            if (
              t.loan_id === l.id &&
              t.transaction_type === 'repayment' &&
              ['full_payment', 'part_payment', 'reloan_payment'].includes(t.payment_apply_to)
            ) {
              const loanCreated = dayjs(l.created_date);
              const paymentDate = dayjs(t.date);
              const monthsDiff = paymentDate.diff(loanCreated, 'month', true);

              if (monthsDiff <= 3) {
                recovered_3_months += Number(t.credit) || 0;
              }
            }
          });
        });

      }

      const recovery_rate_3_months = month_1_defaulted > 0
        ? recovered_3_months / month_1_defaulted
        : 0;

      let score = (recovery_rate_3_months / BENCHMARK) * 100;
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      province_scores.push(score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.30;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      benchmark: "56.05%",
      weight: "30%",
      average_score: province_average.toFixed(2) + "%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/3-month-recovery-achievement/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        benchmark: "56.05%",
        weight: "30%",
        average_score: 0,
        percentage_point: 0
      });
    }

    const today = dayjs();
    const BENCHMARK = 0.5605;

    let district_scores = [];

    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let month_1_defaulted = 0;
      let recovered_3_months = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id, created_date, status FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT loan_id, debit, credit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        const loanDisbursementMap = {};
        const loanMonth1PaymentMap = {};

        loans.forEach(l => {
          loanDisbursementMap[l.id] = 0;
          loanMonth1PaymentMap[l.id] = false;
        });

        transactions.forEach(t => {

          if (t.transaction_type === 'disbursement') {
            loanDisbursementMap[t.loan_id] += Number(t.debit) || 0;
          }

          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'full_payment'
          ) {
            const loanCreated = loans.find(l => l.id === t.loan_id)?.created_date;

            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        const month1DefaultedLoans = loans.filter(l => {
          const loanAgeInMonths = today.diff(dayjs(l.created_date), 'month');
          return l.status === 'disbursed' && !loanMonth1PaymentMap[l.id] && loanAgeInMonths >= 1;
        });

        month1DefaultedLoans.forEach(l => {
          month_1_defaulted += loanDisbursementMap[l.id];
        });

        month1DefaultedLoans.forEach(l => {
          transactions.forEach(t => {
            if (
              t.loan_id === l.id &&
              t.transaction_type === 'repayment' &&
              ['full_payment', 'part_payment', 'reloan_payment'].includes(t.payment_apply_to)
            ) {
              const loanCreated = dayjs(l.created_date);
              const paymentDate = dayjs(t.date);
              const monthsDiff = paymentDate.diff(loanCreated, 'month', true);

              if (monthsDiff <= 3) {
                recovered_3_months += Number(t.credit) || 0;
              }
            }
          });
        });

      }

      const recovery_rate_3_months = month_1_defaulted > 0
        ? recovered_3_months / month_1_defaulted
        : 0;

      let score = (recovery_rate_3_months / BENCHMARK) * 100;
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      district_scores.push(score);
    }

    const district_average =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.30;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      benchmark: "56.05%",
      weight: "30%",
      average_score: district_average.toFixed(2) + "%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//roll rate  control
app.get('/roll-rate-control/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    // ===============================
    // 1️⃣ GET DISBURSED LOANS
    // ===============================
    const [loans] = await pool.query(`
      SELECT l.id, l.first_repayment_date
      FROM loans l
      JOIN users u ON u.id = l.loan_officer_id
      WHERE u.office_id = ?
      AND l.status = 'disbursed'
    `, [office_id]);

    const total_loans = loans.length;

    if (total_loans === 0) {
      return res.json({
        office_id,
        message: "No disbursed loans found",
        score: "0%",
        percentage_point: 0
      });
    }

    let bucket_1_30 = 0;
    let bucket_31_60 = 0;
    let bucket_61_90 = 0;
    let bucket_90_plus = 0;

    const today = new Date();

    // ===============================
    // 2️⃣ CLASSIFY OVERDUE BUCKETS
    // ===============================
    for (let loan of loans) {

      const dueDate = new Date(loan.first_repayment_date);
      const diffTime = today - dueDate;
      const diffDays = diffTime / (1000 * 60 * 60 * 24);

      if (diffDays > 0 && diffDays <= 30) {
        bucket_1_30++;
      } else if (diffDays > 30 && diffDays <= 60) {
        bucket_31_60++;
      } else if (diffDays > 60 && diffDays <= 90) {
        bucket_61_90++;
      } else if (diffDays > 90) {
        bucket_90_plus++;
      }
    }

    // ===============================
    // 3️⃣ CALCULATE ROLL RATES
    // ===============================
    const rr_1_30 = bucket_1_30 / total_loans;
    const rr_31_60 = bucket_31_60 / total_loans;
    const rr_61_90 = bucket_61_90 / total_loans;
    const rr_90_plus = bucket_90_plus / total_loans;

    // ===============================
    // 4️⃣ SCORE (AVERAGE OF ROLL RATES)
    // ===============================
    const score =
      ((rr_1_30 + rr_31_60 + rr_61_90 + rr_90_plus) / 4) * 100;

    // ===============================
    // 5️⃣ PP (20% WEIGHT)
    // ===============================
    const percentage_point = score * 0.20;

    return res.json({
      office_id,
      total_loans,
      buckets: {
        "1-30_days": bucket_1_30,
        "31-60_days": bucket_31_60,
        "61-90_days": bucket_61_90,
        "90+_days": bucket_90_plus
      },
      roll_rates: {
        "1-30_days": (rr_1_30 * 100).toFixed(2) + "%",
        "31-60_days": (rr_31_60 * 100).toFixed(2) + "%",
        "61-90_days": (rr_61_90 * 100).toFixed(2) + "%",
        "90+_days": (rr_90_plus * 100).toFixed(2) + "%"
      },
      score: score.toFixed(2) + "%",
      weight: "20%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province

app.get('/roll-rate-control/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: "0%",
        weight: "20%",
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // 1️⃣ GET DISBURSED LOANS FOR OFFICE
      const [loans] = await pool.query(`
        SELECT l.id, l.first_repayment_date
        FROM loans l
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
        AND l.status = 'disbursed'
      `, [office_id]);

      const total_loans = loans.length;

      if (total_loans === 0) continue;

      let bucket_1_30 = 0;
      let bucket_31_60 = 0;
      let bucket_61_90 = 0;
      let bucket_90_plus = 0;

      const today = new Date();

      // 2️⃣ CLASSIFY OVERDUE BUCKETS
      for (let loan of loans) {

        const dueDate = new Date(loan.first_repayment_date);
        const diffTime = today - dueDate;
        const diffDays = diffTime / (1000 * 60 * 60 * 24);

        if (diffDays > 0 && diffDays <= 30) {
          bucket_1_30++;
        } else if (diffDays > 30 && diffDays <= 60) {
          bucket_31_60++;
        } else if (diffDays > 60 && diffDays <= 90) {
          bucket_61_90++;
        } else if (diffDays > 90) {
          bucket_90_plus++;
        }
      }

      // 3️⃣ CALCULATE ROLL RATES
      const rr_1_30 = bucket_1_30 / total_loans;
      const rr_31_60 = bucket_31_60 / total_loans;
      const rr_61_90 = bucket_61_90 / total_loans;
      const rr_90_plus = bucket_90_plus / total_loans;

      // 4️⃣ SCORE (AVERAGE OF ROLL RATES)
      const score =
        ((rr_1_30 + rr_31_60 + rr_61_90 + rr_90_plus) / 4) * 100;

      province_scores.push(score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.20;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      average_score: province_average.toFixed(2) + "%",
      weight: "20%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/roll-rate-control/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: "0%",
        weight: "20%",
        percentage_point: 0
      });
    }

    let district_scores = [];

    for (const office of offices) {

      const office_id = office.id;

      const [loans] = await pool.query(`
        SELECT l.id, l.first_repayment_date
        FROM loans l
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
        AND l.status = 'disbursed'
      `, [office_id]);

      const total_loans = loans.length;

      if (total_loans === 0) continue;

      let bucket_1_30 = 0;
      let bucket_31_60 = 0;
      let bucket_61_90 = 0;
      let bucket_90_plus = 0;

      const today = new Date();

      for (let loan of loans) {

        const dueDate = new Date(loan.first_repayment_date);
        const diffTime = today - dueDate;
        const diffDays = diffTime / (1000 * 60 * 60 * 24);

        if (diffDays > 0 && diffDays <= 30) {
          bucket_1_30++;
        } else if (diffDays > 30 && diffDays <= 60) {
          bucket_31_60++;
        } else if (diffDays > 60 && diffDays <= 90) {
          bucket_61_90++;
        } else if (diffDays > 90) {
          bucket_90_plus++;
        }
      }

      const rr_1_30 = bucket_1_30 / total_loans;
      const rr_31_60 = bucket_31_60 / total_loans;
      const rr_61_90 = bucket_61_90 / total_loans;
      const rr_90_plus = bucket_90_plus / total_loans;

      const score =
        ((rr_1_30 + rr_31_60 + rr_61_90 + rr_90_plus) / 4) * 100;

      district_scores.push(score);
    }

    const district_average =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.20;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      average_score: district_average.toFixed(2) + "%",
      weight: "20%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//Long term delinquency risk
app.get('/long-term-delinquency-risk/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const [consultants] = await pool.query(`
      SELECT u.id
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        month_1_default_loans: 0,
        long_term_delinquent_loans: 0,
        long_term_default_rate: 0,
        score: 0,
        weight: "10%",
        percentage_point: 0
      });
    }

    let month_1_default_loans = 0;
    let long_term_delinquent_loans = 0;
    const today = dayjs();

    for (const user of consultants) {

      const [loans] = await pool.query(
        `SELECT id, created_date FROM loans WHERE loan_officer_id = ? `,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT loan_id, transaction_type, payment_apply_to, date
        FROM loan_transactions
        WHERE loan_id IN (?)
      `, [loanIds]);

      const loanMonth1PaymentMap = {};
      const loanFullPaymentMap = {};

      loans.forEach(l => {
        loanMonth1PaymentMap[l.id] = false;
        loanFullPaymentMap[l.id] = false;
      });

      transactions.forEach(t => {
        if (
          t.transaction_type === 'repayment' &&
          t.payment_apply_to === 'full_payment'
        ) {
          loanFullPaymentMap[t.loan_id] = true;

          const loanCreated = loans.find(l => l.id === t.loan_id).created_date;

          // Full payment within 1 month?
          if (dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
            loanMonth1PaymentMap[t.loan_id] = true;
          }
        }
      });

      // Month-1 defaults
      const month1Defaults = loans.filter(l => {
        const ageInMonths = today.diff(dayjs(l.created_date), 'month');
        return !loanMonth1PaymentMap[l.id] && ageInMonths >= 1;
      });

      month_1_default_loans += month1Defaults.length;

      // Long-term delinquent (no full payment after 3 months)
      month1Defaults.forEach(l => {
        const ageInMonths = today.diff(dayjs(l.created_date), 'month');
        if (!loanFullPaymentMap[l.id] && ageInMonths >= 3) {
          long_term_delinquent_loans++;
        }
      });
    }

    const long_term_default_rate =
      month_1_default_loans > 0
        ? long_term_delinquent_loans / month_1_default_loans
        : 0;

    const ratePercent = long_term_default_rate * 100;

    // ===============================
    // SCORE CALCULATION
    // ===============================
    let score = 100;

    if (ratePercent > 43.95) {
      const excess = ratePercent - 43.95;
      score = 100 - (excess * 2);
      if (score < 0) score = 0;
    }

    // ===============================
    // PP = Score × 10%
    // ===============================
    const percentage_point = score * 0.10;

    return res.json({
      office_id,
      consultant_count: consultants.length,
      month_1_default_loans,
      long_term_delinquent_loans,
      long_term_default_rate: ratePercent.toFixed(2) + "%",
      target: "43.95%",
      score: score.toFixed(2),
      weight: "10%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province

app.get('/long-term-delinquency-risk/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: 0,
        weight: "10%",
        percentage_point: 0
      });
    }

    const today = dayjs();
    const TARGET = 43.95; // percent

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let month_1_default_loans = 0;
      let long_term_delinquent_loans = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id, created_date FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT loan_id, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        const loanMonth1PaymentMap = {};
        const loanFullPaymentMap = {};

        loans.forEach(l => {
          loanMonth1PaymentMap[l.id] = false;
          loanFullPaymentMap[l.id] = false;
        });

        transactions.forEach(t => {
          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'full_payment'
          ) {
            loanFullPaymentMap[t.loan_id] = true;

            const loanCreated = loans.find(l => l.id === t.loan_id)?.created_date;

            // Full payment within 1 month?
            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        // Month-1 defaults
        const month1Defaults = loans.filter(l => {
          const ageInMonths = today.diff(dayjs(l.created_date), 'month');
          return !loanMonth1PaymentMap[l.id] && ageInMonths >= 1;
        });

        month_1_default_loans += month1Defaults.length;

        // Long-term delinquent (no full payment after 3 months)
        month1Defaults.forEach(l => {
          const ageInMonths = today.diff(dayjs(l.created_date), 'month');
          if (!loanFullPaymentMap[l.id] && ageInMonths >= 3) {
            long_term_delinquent_loans++;
          }
        });

      }

      const long_term_default_rate =
        month_1_default_loans > 0
          ? long_term_delinquent_loans / month_1_default_loans
          : 0;

      const ratePercent = long_term_default_rate * 100;

      // ===============================
      // SCORE CALCULATION (same)
      // ===============================
      let score = 100;

      if (ratePercent > TARGET) {
        const excess = ratePercent - TARGET;
        score = 100 - (excess * 2);
        if (score < 0) score = 0;
      }

      province_scores.push(score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.10;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      target: "43.95%",
      average_score: province_average.toFixed(2),
      weight: "10%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/long-term-delinquency-risk/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: 0,
        weight: "10%",
        percentage_point: 0
      });
    }

    const today = dayjs();
    const TARGET = 43.95;

    let district_scores = [];

    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let month_1_default_loans = 0;
      let long_term_delinquent_loans = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id, created_date FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT loan_id, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        const loanMonth1PaymentMap = {};
        const loanFullPaymentMap = {};

        loans.forEach(l => {
          loanMonth1PaymentMap[l.id] = false;
          loanFullPaymentMap[l.id] = false;
        });

        transactions.forEach(t => {
          if (
            t.transaction_type === 'repayment' &&
            t.payment_apply_to === 'full_payment'
          ) {
            loanFullPaymentMap[t.loan_id] = true;

            const loanCreated = loans.find(l => l.id === t.loan_id)?.created_date;

            if (loanCreated && dayjs(t.date).diff(dayjs(loanCreated), 'month') < 1) {
              loanMonth1PaymentMap[t.loan_id] = true;
            }
          }
        });

        const month1Defaults = loans.filter(l => {
          const ageInMonths = today.diff(dayjs(l.created_date), 'month');
          return !loanMonth1PaymentMap[l.id] && ageInMonths >= 1;
        });

        month_1_default_loans += month1Defaults.length;

        month1Defaults.forEach(l => {
          const ageInMonths = today.diff(dayjs(l.created_date), 'month');
          if (!loanFullPaymentMap[l.id] && ageInMonths >= 3) {
            long_term_delinquent_loans++;
          }
        });

      }

      const long_term_default_rate =
        month_1_default_loans > 0
          ? long_term_delinquent_loans / month_1_default_loans
          : 0;

      const ratePercent = long_term_default_rate * 100;

      let score = 100;

      if (ratePercent > TARGET) {
        const excess = ratePercent - TARGET;
        score = 100 - (excess * 2);
        if (score < 0) score = 0;
      }

      district_scores.push(score);
    }

    const district_average =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.10;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      target: "43.95%",
      average_score: district_average.toFixed(2),
      weight: "10%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//REVENUE & PERFORMANCE METRICS INDEX (RPMI)
//Revenue Achievement

app.get('/revenue-achievement/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const EXPECTED_REVENUE = 418600;

    const [consultants] = await pool.query(`
      SELECT u.id
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    if (!consultants.length) {
      return res.json({
        office_id,
        consultant_count: 0,
        actual_revenue: 0,
        expected_revenue: EXPECTED_REVENUE,
        score: 0,
        weight: "40%",
        percentage_point: 0
      });
    }

    let total_revenue = 0;

    // ✅ Use CURRENT CALENDAR MONTH
    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    for (const user of consultants) {

      const [loans] = await pool.query(
        `SELECT id FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT credit, transaction_type, payment_apply_to
        FROM loan_transactions
        WHERE loan_id IN (?)
          AND date >= ?
          AND date <= ?
      `, [loanIds, start_date, end_date]);

      transactions.forEach(t => {
        if (
          t.transaction_type === 'repayment' &&
          ['part_payment', 'full_payment', 'reloan_payment']
            .includes(t.payment_apply_to)
        ) {
          total_revenue += Number(t.credit) || 0;
        }
      });
    }

    // ===============================
    // SCORE CALCULATION
    // ===============================
    let score = EXPECTED_REVENUE > 0
      ? (total_revenue / EXPECTED_REVENUE) * 100
      : 0;

    if (score > 100) score = 100; // optional cap

    const percentage_point = score * 0.40;

    return res.json({
      office_id,
      consultant_count: consultants.length,
      period: `${start_date} to ${end_date}`,
      actual_revenue: total_revenue.toFixed(2),
      expected_revenue: EXPECTED_REVENUE,
      score: score.toFixed(2),
      weight: "40%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province
app.get('/revenue-achievement/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    const EXPECTED_REVENUE = 418600;

    // ✅ Use CURRENT CALENDAR MONTH (same as yours)
    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        expected_revenue: EXPECTED_REVENUE,
        average_score: 0,
        weight: "40%",
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_revenue = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        transactions.forEach(t => {
          if (
            t.transaction_type === 'repayment' &&
            ['part_payment', 'full_payment', 'reloan_payment'].includes(t.payment_apply_to)
          ) {
            total_revenue += Number(t.credit) || 0;
          }
        });
      }

      // ===============================
      // OFFICE SCORE
      // ===============================
      let score = EXPECTED_REVENUE > 0
        ? (total_revenue / EXPECTED_REVENUE) * 100
        : 0;

      if (score > 100) score = 100; // keep your cap
      if (score < 0) score = 0;

      province_scores.push(score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.40;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      period: `${start_date} to ${end_date}`,
      expected_revenue: EXPECTED_REVENUE,
      average_score: province_average.toFixed(2),
      weight: "40%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/revenue-achievement/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const EXPECTED_REVENUE = 418600;

    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        expected_revenue: EXPECTED_REVENUE,
        average_score: 0,
        weight: "40%",
        percentage_point: 0
      });
    }

    let district_scores = [];

    for (const office of offices) {

      const office_id = office.id;

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_revenue = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT credit, transaction_type, payment_apply_to
          FROM loan_transactions
          WHERE loan_id IN (?)
            AND date >= ?
            AND date <= ?
        `, [loanIds, start_date, end_date]);

        transactions.forEach(t => {
          if (
            t.transaction_type === 'repayment' &&
            ['part_payment', 'full_payment', 'reloan_payment'].includes(t.payment_apply_to)
          ) {
            total_revenue += Number(t.credit) || 0;
          }
        });
      }

      let score = EXPECTED_REVENUE > 0
        ? (total_revenue / EXPECTED_REVENUE) * 100
        : 0;

      if (score > 100) score = 100;
      if (score < 0) score = 0;

      district_scores.push(score);
    }

    const district_average =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.40;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      period: `${start_date} to ${end_date}`,
      expected_revenue: EXPECTED_REVENUE,
      average_score: district_average.toFixed(2),
      weight: "40%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//effiency ratio

app.get('/efficiency-ratio/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    const prev_start_date = dayjs().subtract(1, 'month').startOf('month').format('YYYY-MM-DD');
const prev_end_date = dayjs().subtract(1, 'month').endOf('month').format('YYYY-MM-DD');

    // ===============================
    // 1️⃣ OPERATING COSTS
    // ===============================
    const [expenses] = await pool.query(`
      SELECT amount
      FROM expenses
      WHERE office_id = ?
        AND date >= ?
        AND date <= ?
    `, [office_id, start_date, end_date]);

    const operating_costs = expenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0
    );

    // ===============================
    // 2️⃣ GET ALL LOANS IN OFFICE
    // ===============================
    const [consultants] = await pool.query(`
      SELECT u.id
      FROM users u
      JOIN role_users ru ON ru.user_id = u.id
      WHERE ru.role_id = 3
        AND u.office_id = ?
    `, [office_id]);

    let total_disbursed = 0;
    let total_repayments = 0;

    for (const user of consultants) {

      const [loans] = await pool.query(
        `SELECT id FROM loans WHERE loan_officer_id = ?`,
        [user.id]
      );

      if (!loans.length) continue;

      const loanIds = loans.map(l => l.id);

      const [transactions] = await pool.query(`
        SELECT debit, credit, transaction_type, payment_apply_to, date
        FROM loan_transactions
        WHERE loan_id IN (?)
      `, [loanIds]);

      transactions.forEach(t => {

        // Total disbursed (all-time principal)
    if (
  t.transaction_type?.toLowerCase().trim() === 'disbursement' &&
  new Date(t.date) >= new Date(prev_start_date) &&
  new Date(t.date) <= new Date(prev_end_date)
) {
  total_disbursed += Number(t.debit) || 0;
}

        // Repayments this month
     if (
  t.transaction_type?.toLowerCase().trim() === 'repayment' &&
  new Date(t.date) >= new Date(start_date) &&
  new Date(t.date) <= new Date(end_date) &&
  ['part_payment', 'full_payment', 'reloan_payment']
    .includes(t.payment_apply_to?.toLowerCase().trim())
) {
  total_repayments += Number(t.credit) || 0;
}

      });
    }

    // ===============================
    // 3️⃣ CALCULATE INCOME
    // ===============================
    const income = total_repayments - total_disbursed;

    const CIR = income > 0
      ? operating_costs / income
      : 0;

    // ===============================
    // 4️⃣ SCORE & PP
    // ===============================
    let score = CIR > 0
      ? 0.55 / CIR
      : 0;

    if (score > 100) score = 100;

    const percentage_point = score * 0.30;

    return res.json({
      office_id,
      period: `${start_date} to ${end_date}`,
      operating_costs: operating_costs.toFixed(2),
      income: income.toFixed(2),
      CIR: CIR.toFixed(4),
      target: "55%",
      repayments: total_repayments,
      disbursed: total_disbursed,
      score: score.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province

app.get('/efficiency-ratio/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    const prev_start_date = dayjs().subtract(1, 'month').startOf('month').format('YYYY-MM-DD');
    const prev_end_date = dayjs().subtract(1, 'month').endOf('month').format('YYYY-MM-DD');

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        target: "55%",
        average_score: 0,
        weight: "30%",
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // ===============================
      // 1️⃣ OPERATING COSTS (THIS MONTH)
      // ===============================
      const [expenses] = await pool.query(`
        SELECT amount
        FROM expenses
        WHERE office_id = ?
          AND date >= ?
          AND date <= ?
      `, [office_id, start_date, end_date]);

      const operating_costs = expenses.reduce(
        (sum, e) => sum + (Number(e.amount) || 0),
        0
      );

      // ===============================
      // 2️⃣ GET CONSULTANTS IN OFFICE
      // ===============================
      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let total_repayments = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT debit, credit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        transactions.forEach(t => {

          // Disbursements (PREVIOUS MONTH)
          if (
            t.transaction_type?.toLowerCase().trim() === 'disbursement' &&
            new Date(t.date) >= new Date(prev_start_date) &&
            new Date(t.date) <= new Date(prev_end_date)
          ) {
            total_disbursed += Number(t.debit) || 0;
          }

          // Repayments (THIS MONTH)
          if (
            t.transaction_type?.toLowerCase().trim() === 'repayment' &&
            new Date(t.date) >= new Date(start_date) &&
            new Date(t.date) <= new Date(end_date) &&
            ['part_payment', 'full_payment', 'reloan_payment']
              .includes(t.payment_apply_to?.toLowerCase().trim())
          ) {
            total_repayments += Number(t.credit) || 0;
          }

        });
      }

      // ===============================
      // 3️⃣ CALCULATE INCOME & CIR
      // ===============================
      const income = total_repayments - total_disbursed;

      const CIR = income > 0
        ? operating_costs / income
        : 0;

      // ===============================
      // 4️⃣ SCORE
      // ===============================
      let score = CIR > 0
        ? 0.55 / CIR
        : 0;

      // keep your cap behavior
      if (score > 100) score = 100;
      if (score < 0) score = 0;

      province_scores.push(score);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    const percentage_point = province_average * 0.30;

    return res.json({
      province_id,
      period: `${start_date} to ${end_date}`,
      target: "55%",
      offices_count: province_scores.length,
      average_score: province_average.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/efficiency-ratio/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    const prev_start_date = dayjs().subtract(1, 'month').startOf('month').format('YYYY-MM-DD');
    const prev_end_date = dayjs().subtract(1, 'month').endOf('month').format('YYYY-MM-DD');

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        target: "55%",
        average_score: 0,
        weight: "30%",
        percentage_point: 0
      });
    }

    let district_scores = [];

    for (const office of offices) {

      const office_id = office.id;

      const [expenses] = await pool.query(`
        SELECT amount
        FROM expenses
        WHERE office_id = ?
          AND date >= ?
          AND date <= ?
      `, [office_id, start_date, end_date]);

      const operating_costs = expenses.reduce(
        (sum, e) => sum + (Number(e.amount) || 0),
        0
      );

      const [consultants] = await pool.query(`
        SELECT u.id
        FROM users u
        JOIN role_users ru ON ru.user_id = u.id
        WHERE ru.role_id = 3
          AND u.office_id = ?
      `, [office_id]);

      if (!consultants.length) continue;

      let total_disbursed = 0;
      let total_repayments = 0;

      for (const user of consultants) {

        const [loans] = await pool.query(
          `SELECT id FROM loans WHERE loan_officer_id = ?`,
          [user.id]
        );

        if (!loans.length) continue;

        const loanIds = loans.map(l => l.id);

        const [transactions] = await pool.query(`
          SELECT debit, credit, transaction_type, payment_apply_to, date
          FROM loan_transactions
          WHERE loan_id IN (?)
        `, [loanIds]);

        transactions.forEach(t => {

          if (
            t.transaction_type?.toLowerCase().trim() === 'disbursement' &&
            new Date(t.date) >= new Date(prev_start_date) &&
            new Date(t.date) <= new Date(prev_end_date)
          ) {
            total_disbursed += Number(t.debit) || 0;
          }

          if (
            t.transaction_type?.toLowerCase().trim() === 'repayment' &&
            new Date(t.date) >= new Date(start_date) &&
            new Date(t.date) <= new Date(end_date) &&
            ['part_payment', 'full_payment', 'reloan_payment']
              .includes(t.payment_apply_to?.toLowerCase().trim())
          ) {
            total_repayments += Number(t.credit) || 0;
          }

        });
      }

      const income = total_repayments - total_disbursed;

      const CIR = income > 0
        ? operating_costs / income
        : 0;

      let score = CIR > 0
        ? 0.55 / CIR
        : 0;

      if (score > 100) score = 100;
      if (score < 0) score = 0;

      district_scores.push(score);
    }

    const district_average =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const percentage_point = district_average * 0.30;

    return res.json({
      district_id,
      period: `${start_date} to ${end_date}`,
      target: "55%",
      offices_count: district_scores.length,
      average_score: district_average.toFixed(2),
      weight: "30%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});



//Profitability Contribution
app.get('/profitability-contribution/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    // ===============================
    // 1️⃣ COMPANY OPERATING COSTS
    // ===============================
    const [companyExpenses] = await pool.query(`
      SELECT amount
      FROM expenses
      WHERE date >= ?
        AND date <= ?
    `, [start_date, end_date]);

    const company_operating_costs = companyExpenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0
    );

    // ===============================
    // 2️⃣ COMPANY REVENUE
    // ===============================
    const [companyRevenueTx] = await pool.query(`
      SELECT credit
      FROM loan_transactions
      WHERE transaction_type = 'repayment'
        AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        AND date >= ?
        AND date <= ?
    `, [start_date, end_date]);

    const company_revenue = companyRevenueTx.reduce(
      (sum, t) => sum + (Number(t.credit) || 0),
      0
    );

    const company_net_contribution =
      company_revenue - company_operating_costs;

    // ===============================
    // 3️⃣ BRANCH OPERATING COSTS
    // ===============================
    const [branchExpenses] = await pool.query(`
      SELECT amount
      FROM expenses
      WHERE office_id = ?
        AND date >= ?
        AND date <= ?
    `, [office_id, start_date, end_date]);

    const branch_operating_costs = branchExpenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0
    );

    // ===============================
    // 4️⃣ BRANCH REVENUE
    // ===============================
    const [branchRevenueTx] = await pool.query(`
      SELECT lt.credit
      FROM loan_transactions lt
      JOIN loans l ON l.id = lt.loan_id
      JOIN users u ON u.id = l.loan_officer_id
      WHERE u.office_id = ?
        AND lt.transaction_type = 'repayment'
        AND lt.payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        AND lt.date >= ?
        AND lt.date <= ?
    `, [office_id, start_date, end_date]);

    const branch_revenue = branchRevenueTx.reduce(
      (sum, t) => sum + (Number(t.credit) || 0),
      0
    );

    const branch_net_contribution =
      branch_revenue - branch_operating_costs;

    // ===============================
    // 5️⃣ SCORE & PP
    // ===============================
    let score = company_net_contribution !== 0
      ? branch_net_contribution / company_net_contribution
      : 0;

    if (score > 1.5) score = 1.5; // cap at 150%

    const percentage_point = score * 0.20;

    return res.json({
      office_id,
      period: `${start_date} to ${end_date}`,
      company_net_contribution: company_net_contribution.toFixed(2),
      branch_net_contribution: branch_net_contribution.toFixed(2),
      score: (score * 100).toFixed(2) + "%",
      weight: "20%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});


//province
app.get('/profitability-contribution/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    // ===============================
    // 1️⃣ COMPANY OPERATING COSTS (THIS MONTH)
    // ===============================
    const [companyExpenses] = await pool.query(`
      SELECT amount
      FROM expenses
      WHERE date >= ?
        AND date <= ?
    `, [start_date, end_date]);

    const company_operating_costs = companyExpenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0
    );

    // ===============================
    // 2️⃣ COMPANY REVENUE (THIS MONTH)
    // ===============================
    const [companyRevenueTx] = await pool.query(`
      SELECT credit
      FROM loan_transactions
      WHERE transaction_type = 'repayment'
        AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        AND date >= ?
        AND date <= ?
    `, [start_date, end_date]);

    const company_revenue = companyRevenueTx.reduce(
      (sum, t) => sum + (Number(t.credit) || 0),
      0
    );

    const company_net_contribution =
      company_revenue - company_operating_costs;

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        company_net_contribution: company_net_contribution.toFixed(2),
        average_score: "0%",
        weight: "20%",
        percentage_point: 0
      });
    }

    let province_scores = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {

      const office_id = office.id;

      // 3️⃣ BRANCH OPERATING COSTS
      const [branchExpenses] = await pool.query(`
        SELECT amount
        FROM expenses
        WHERE office_id = ?
          AND date >= ?
          AND date <= ?
      `, [office_id, start_date, end_date]);

      const branch_operating_costs = branchExpenses.reduce(
        (sum, e) => sum + (Number(e.amount) || 0),
        0
      );

      // 4️⃣ BRANCH REVENUE
      const [branchRevenueTx] = await pool.query(`
        SELECT lt.credit
        FROM loan_transactions lt
        JOIN loans l ON l.id = lt.loan_id
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
          AND lt.transaction_type = 'repayment'
          AND lt.payment_apply_to IN ('part_payment','full_payment','reloan_payment')
          AND lt.date >= ?
          AND lt.date <= ?
      `, [office_id, start_date, end_date]);

      const branch_revenue = branchRevenueTx.reduce(
        (sum, t) => sum + (Number(t.credit) || 0),
        0
      );

      const branch_net_contribution =
        branch_revenue - branch_operating_costs;

      // 5️⃣ SCORE (same as yours)
      let score = company_net_contribution !== 0
        ? branch_net_contribution / company_net_contribution
        : 0;

      if (score > 1.5) score = 1.5; // cap at 150%
      if (score < 0) score = 0;

      // store as percentage score (0-150)
      province_scores.push(score * 100);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const province_average =
      province_scores.reduce((sum, s) => sum + s, 0) /
      (province_scores.length || 1);

    // Your PP formula used ratio (0-1.5) * 0.20.
    // Since we stored % (0-150), convert back to ratio for PP:
    const avg_ratio = province_average / 100;

    const percentage_point = avg_ratio * 0.20;

    return res.json({
      province_id,
      offices_count: province_scores.length,
      period: `${start_date} to ${end_date}`,
      company_net_contribution: company_net_contribution.toFixed(2),
      average_score: province_average.toFixed(2) + "%", // up to 150%
      weight: "20%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

//district
app.get('/profitability-contribution/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const start_date = dayjs().startOf('month').format('YYYY-MM-DD');
    const end_date = dayjs().endOf('month').format('YYYY-MM-DD');

    const [companyExpenses] = await pool.query(`
      SELECT amount
      FROM expenses
      WHERE date >= ?
        AND date <= ?
    `, [start_date, end_date]);

    const company_operating_costs = companyExpenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0
    );

    const [companyRevenueTx] = await pool.query(`
      SELECT credit
      FROM loan_transactions
      WHERE transaction_type = 'repayment'
        AND payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        AND date >= ?
        AND date <= ?
    `, [start_date, end_date]);

    const company_revenue = companyRevenueTx.reduce(
      (sum, t) => sum + (Number(t.credit) || 0),
      0
    );

    const company_net_contribution =
      company_revenue - company_operating_costs;

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        period: `${start_date} to ${end_date}`,
        company_net_contribution: company_net_contribution.toFixed(2),
        average_score: "0%",
        weight: "20%",
        percentage_point: 0
      });
    }

    let district_scores = [];

    for (const office of offices) {

      const office_id = office.id;

      const [branchExpenses] = await pool.query(`
        SELECT amount
        FROM expenses
        WHERE office_id = ?
          AND date >= ?
          AND date <= ?
      `, [office_id, start_date, end_date]);

      const branch_operating_costs = branchExpenses.reduce(
        (sum, e) => sum + (Number(e.amount) || 0),
        0
      );

      const [branchRevenueTx] = await pool.query(`
        SELECT lt.credit
        FROM loan_transactions lt
        JOIN loans l ON l.id = lt.loan_id
        JOIN users u ON u.id = l.loan_officer_id
        WHERE u.office_id = ?
          AND lt.transaction_type = 'repayment'
          AND lt.payment_apply_to IN ('part_payment','full_payment','reloan_payment')
          AND lt.date >= ?
          AND lt.date <= ?
      `, [office_id, start_date, end_date]);

      const branch_revenue = branchRevenueTx.reduce(
        (sum, t) => sum + (Number(t.credit) || 0),
        0
      );

      const branch_net_contribution =
        branch_revenue - branch_operating_costs;

      let score = company_net_contribution !== 0
        ? branch_net_contribution / company_net_contribution
        : 0;

      if (score > 1.5) score = 1.5;
      if (score < 0) score = 0;

      district_scores.push(score * 100);
    }

    const district_average =
      district_scores.reduce((sum, s) => sum + s, 0) /
      (district_scores.length || 1);

    const avg_ratio = district_average / 100;

    const percentage_point = avg_ratio * 0.20;

    return res.json({
      district_id,
      offices_count: district_scores.length,
      period: `${start_date} to ${end_date}`,
      company_net_contribution: company_net_contribution.toFixed(2),
      average_score: district_average.toFixed(2) + "%",
      weight: "20%",
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});



//Groth Trajectory

app.get('/growth-trajectory/:office_id', async (req, res) => {
  try {
    const { office_id } = req.params;

    // Current month
    const currentStart = new Date();
    currentStart.setDate(1);
    currentStart.setHours(0, 0, 0, 0);

    const currentEnd = new Date();
    currentEnd.setMonth(currentEnd.getMonth() + 1);
    currentEnd.setDate(0);
    currentEnd.setHours(23, 59, 59, 999);

    // Previous month
    const previousStart = new Date(currentStart);
    previousStart.setMonth(previousStart.getMonth() - 1);

    const previousEnd = new Date(currentStart);
    previousEnd.setDate(0);
    previousEnd.setHours(23, 59, 59, 999);

    // Revenue calculation
    const calculateRevenue = async (startDate, endDate) => {

      const [transactions] = await pool.query(
        `
        SELECT 
          t.credit
        FROM loan_transactions t
        JOIN loans l ON l.id = t.loan_id
        WHERE l.office_id = ?
        AND t.payment_apply_to IN ('part_payment','full_payment','reloan_payment')
        AND t.date BETWEEN ? AND ?
        `,
        [office_id, startDate, endDate]
      );

      let totalRevenue = 0;

      for (let tx of transactions) {
        totalRevenue += Number(tx.credit) || 0;
      }

      return totalRevenue;
    };

    const currentRevenue = await calculateRevenue(currentStart, currentEnd);
    const previousRevenue = await calculateRevenue(previousStart, previousEnd);

    let momRevenue = 0;

    if (previousRevenue > 0) {
      momRevenue = (currentRevenue - previousRevenue) / previousRevenue;
    }

    // Score calculation
    let score = (momRevenue / 0.025) * 100;

    if (score > 100) score = 100;
    if (score < 0) score = 0;

    const PP = score;

    res.json({
      office_id,
      current_month_revenue: currentRevenue,
      previous_month_revenue: previousRevenue,
      mom_revenue: momRevenue,
      score,
      PP,
      currentStart,
      currentEnd
      
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});


//province
app.get('/growth-trajectory/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    // ===============================
    // Current month
    // ===============================
    const currentStart = new Date();
    currentStart.setDate(1);
    currentStart.setHours(0, 0, 0, 0);

    const currentEnd = new Date();
    currentEnd.setMonth(currentEnd.getMonth() + 1);
    currentEnd.setDate(0);
    currentEnd.setHours(23, 59, 59, 999);

    // ===============================
    // Previous month
    // ===============================
    const previousStart = new Date(currentStart);
    previousStart.setMonth(previousStart.getMonth() - 1);

    const previousEnd = new Date(currentStart);
    previousEnd.setDate(0);
    previousEnd.setHours(23, 59, 59, 999);

    // ===============================
    // GET OFFICES IN PROVINCE
    // ===============================
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: 0,
        PP: 0,
        currentStart,
        currentEnd,
        previousStart,
        previousEnd
      });
    }

    // Revenue calculation per office
    const calculateRevenueForOffice = async (office_id, startDate, endDate) => {
      const [transactions] = await pool.query(`
        SELECT t.credit
        FROM loan_transactions t
        JOIN loans l ON l.id = t.loan_id
        WHERE l.office_id = ?
          AND t.payment_apply_to IN ('part_payment','full_payment','reloan_payment')
          AND t.date BETWEEN ? AND ?
      `, [office_id, startDate, endDate]);

      return transactions.reduce((sum, tx) => sum + (Number(tx.credit) || 0), 0);
    };

    let office_scores = [];
    let office_mom_values = [];

    // ===============================
    // LOOP THROUGH OFFICES
    // ===============================
    for (const office of offices) {
      const office_id = office.id;

      const currentRevenue = await calculateRevenueForOffice(office_id, currentStart, currentEnd);
      const previousRevenue = await calculateRevenueForOffice(office_id, previousStart, previousEnd);

      let momRevenue = 0;
      if (previousRevenue > 0) {
        momRevenue = (currentRevenue - previousRevenue) / previousRevenue;
      }

      let score = (momRevenue / 0.025) * 100;

      if (score > 100) score = 100;
      if (score < 0) score = 0;

      office_scores.push(score);
      office_mom_values.push(momRevenue);
    }

    // ===============================
    // PROVINCE AVERAGE
    // ===============================
    const average_score =
      office_scores.reduce((sum, s) => sum + s, 0) /
      (office_scores.length || 1);

    const avg_mom_revenue =
      office_mom_values.reduce((sum, m) => sum + m, 0) /
      (office_mom_values.length || 1);

    const PP = average_score; // same as your endpoint

    return res.json({
      province_id,
      offices_count: offices.length,
      avg_mom_revenue,
      average_score,
      PP,
      currentStart,
      currentEnd,
      previousStart,
      previousEnd
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

//district
app.get('/growth-trajectory/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const currentStart = new Date();
    currentStart.setDate(1);
    currentStart.setHours(0, 0, 0, 0);

    const currentEnd = new Date();
    currentEnd.setMonth(currentEnd.getMonth() + 1);
    currentEnd.setDate(0);
    currentEnd.setHours(23, 59, 59, 999);

    const previousStart = new Date(currentStart);
    previousStart.setMonth(previousStart.getMonth() - 1);

    const previousEnd = new Date(currentStart);
    previousEnd.setDate(0);
    previousEnd.setHours(23, 59, 59, 999);

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: 0,
        PP: 0,
        currentStart,
        currentEnd,
        previousStart,
        previousEnd
      });
    }

    const calculateRevenueForOffice = async (office_id, startDate, endDate) => {
      const [transactions] = await pool.query(`
        SELECT t.credit
        FROM loan_transactions t
        JOIN loans l ON l.id = t.loan_id
        WHERE l.office_id = ?
          AND t.payment_apply_to IN ('part_payment','full_payment','reloan_payment')
          AND t.date BETWEEN ? AND ?
      `, [office_id, startDate, endDate]);

      return transactions.reduce((sum, tx) => sum + (Number(tx.credit) || 0), 0);
    };

    let office_scores = [];
    let office_mom_values = [];

    for (const office of offices) {
      const office_id = office.id;

      const currentRevenue = await calculateRevenueForOffice(office_id, currentStart, currentEnd);
      const previousRevenue = await calculateRevenueForOffice(office_id, previousStart, previousEnd);

      let momRevenue = 0;
      if (previousRevenue > 0) {
        momRevenue = (currentRevenue - previousRevenue) / previousRevenue;
      }

      let score = (momRevenue / 0.025) * 100;

      if (score > 100) score = 100;
      if (score < 0) score = 0;

      office_scores.push(score);
      office_mom_values.push(momRevenue);
    }

    const average_score =
      office_scores.reduce((sum, s) => sum + s, 0) /
      (office_scores.length || 1);

    const avg_mom_revenue =
      office_mom_values.reduce((sum, m) => sum + m, 0) /
      (office_mom_values.length || 1);

    const PP = average_score;

    return res.json({
      district_id,
      offices_count: offices.length,
      avg_mom_revenue,
      average_score,
      PP,
      currentStart,
      currentEnd,
      previousStart,
      previousEnd
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});


app.get('/office-cash-balance/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const startLimitDate = '2025-01-04';
    const todaysDate = dayjs().format('YYYY-MM-DD');

    // ===============================
    // GET LAST LEDGER ENTRY
    // ===============================
    const [ledger] = await pool.query(`
      SELECT cash_balance, total_income
      FROM general_ledger
      WHERE office_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `, [office_id]);

    const recentLedgerEntry = ledger.length ? ledger[0] : null;

    const openingBalance = recentLedgerEntry
      ? Number(recentLedgerEntry.cash_balance)
      : 0;

    const totalIncome = recentLedgerEntry
      ? Number(recentLedgerEntry.total_income)
      : 0;

    // ===============================
    // ADVANCES GIVEN
    // ===============================
    const [advancesTotalResult] = await pool.query(`
      SELECT SUM(amount) as total
      FROM advances
      WHERE office_id = ?
      AND status IN ('approved','closed')
      AND date_approved BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const advancesTotal = Number(advancesTotalResult[0].total) || 0;

    // ===============================
    // ADVANCES PAID BACK
    // ===============================
    const [advancesPaidResult] = await pool.query(`
      SELECT SUM(at.amount_paid) as total
      FROM advance_transactions at
      JOIN advances a ON a.id = at.advance_id
      WHERE a.office_id = ?
      AND at.last_update_date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const advancesTotalPaid = Number(advancesPaidResult[0].total) || 0;

    // ===============================
    // EXPENSES
    // ===============================
    const [expensesResult] = await pool.query(`
      SELECT SUM(amount) as total
      FROM expenses
      WHERE office_id = ?
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const expensesTotal = Number(expensesResult[0].total) || 0;

    // ===============================
    // DEPOSITS
    // ===============================
    const [depositsResult] = await pool.query(`
      SELECT SUM(amount) as total
      FROM deposits
      WHERE office = ?
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const depositsTotal = Number(depositsResult[0].total) || 0;

    // ===============================
    // FULL PAYMENTS
    // ===============================
    const [fullPaymentsResult] = await pool.query(`
      SELECT SUM(credit) as total
      FROM loan_transactions
      WHERE office_id = ?
      AND transaction_type = 'repayment'
      AND payment_apply_to = 'full_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const fullPaymentsTotal = Number(fullPaymentsResult[0].total) || 0;

    // ===============================
    // RELOAN PAYMENTS
    // ===============================
    const [reloanResult] = await pool.query(`
      SELECT SUM(credit) as total
      FROM loan_transactions
      WHERE office_id = ?
      AND payment_apply_to = 'reloan_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const reloanedAmountTotal = Number(reloanResult[0].total) || 0;

    // ===============================
    // PART PAYMENTS
    // ===============================
    const [partPaymentResult] = await pool.query(`
      SELECT SUM(credit) as total
      FROM loan_transactions
      WHERE office_id = ?
      AND payment_apply_to = 'part_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const partPaymentTotal = Number(partPaymentResult[0].total) || 0;

    // ===============================
    // NEW LOANS DISBURSED
    // ===============================
    const [newLoansResult] = await pool.query(`
      SELECT SUM(debit) as total
      FROM loan_transactions
      WHERE office_id = ?
      AND transaction_type = 'disbursement'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const newLoansTotal = Number(newLoansResult[0].total) || 0;

    // ===============================
    // CALCULATE NET CHANGE
    // ===============================
    const netChange =
      fullPaymentsTotal +
      reloanedAmountTotal +
      partPaymentTotal +
      advancesTotalPaid +
      totalIncome -
      (advancesTotal + expensesTotal + newLoansTotal + depositsTotal);

    // ===============================
    // CLOSING BALANCE
    // ===============================
    const closingBalance = openingBalance + netChange;

    return res.json({
      office_id,
      opening_balance: openingBalance.toFixed(2),
      net_change: netChange.toFixed(2),
      closing_balance: closingBalance.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});



app.get('/cash-position-score/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const startLimitDate = '2025-01-04';
    const todaysDate = dayjs().format('YYYY-MM-DD');

    // ===============================
    // GET LAST LEDGER ENTRY
    // ===============================
    const [ledger] = await pool.query(`
      SELECT cash_balance, total_income
      FROM general_ledger
      WHERE office_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `, [office_id]);

    const recentLedgerEntry = ledger.length ? ledger[0] : null;

    const openingBalance = recentLedgerEntry
      ? Number(recentLedgerEntry.cash_balance)
      : 0;

    const totalIncome = recentLedgerEntry
      ? Number(recentLedgerEntry.total_income)
      : 0;

    // ===============================
    // ADVANCES
    // ===============================
    const [[advances]] = await pool.query(`
      SELECT SUM(amount) total
      FROM advances
      WHERE office_id = ?
      AND status IN ('approved','closed')
      AND date_approved BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const advancesTotal = Number(advances.total) || 0;

    // ===============================
    // ADVANCE PAYMENTS
    // ===============================
    const [[advancesPaid]] = await pool.query(`
      SELECT SUM(at.amount_paid) total
      FROM advance_transactions at
      JOIN advances a ON a.id = at.advance_id
      WHERE a.office_id = ?
      AND at.last_update_date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const advancesTotalPaid = Number(advancesPaid.total) || 0;

    // ===============================
    // EXPENSES
    // ===============================
    const [[expenses]] = await pool.query(`
      SELECT SUM(amount) total
      FROM expenses
      WHERE office_id = ?
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const expensesTotal = Number(expenses.total) || 0;

    // ===============================
    // DEPOSITS
    // ===============================
    const [[deposits]] = await pool.query(`
      SELECT SUM(amount) total
      FROM deposits
      WHERE office = ?
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const depositsTotal = Number(deposits.total) || 0;

    // ===============================
    // FULL PAYMENTS
    // ===============================
    const [[fullPayments]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND transaction_type = 'repayment'
      AND payment_apply_to = 'full_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const fullPaymentsTotal = Number(fullPayments.total) || 0;

    // ===============================
    // RELOAN PAYMENTS
    // ===============================
    const [[reloan]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND payment_apply_to = 'reloan_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const reloanedAmountTotal = Number(reloan.total) || 0;

    // ===============================
    // PART PAYMENTS
    // ===============================
    const [[partPayment]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND payment_apply_to = 'part_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const partPaymentTotal = Number(partPayment.total) || 0;

    // ===============================
    // NEW LOANS
    // ===============================
    const [[newLoans]] = await pool.query(`
      SELECT SUM(debit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND transaction_type = 'disbursement'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const newLoansTotal = Number(newLoans.total) || 0;

    // ===============================
    // NET CHANGE
    // ===============================
    const netChange =
      fullPaymentsTotal +
      reloanedAmountTotal +
      partPaymentTotal +
      advancesTotalPaid +
      totalIncome -
      (advancesTotal + expensesTotal + newLoansTotal + depositsTotal);

    const closingBalance = openingBalance + netChange;

    // ===============================
    // CASH POSITION SCORE
    // ===============================
    let score = 0;

    if (closingBalance >= 20000 && closingBalance <= 30000) {
      score = 100;
    }

    else if (closingBalance > 30000 && closingBalance <= 50000) {
      score = 100 - ((closingBalance - 30000) / 20000) * 40;
    }

    else if (closingBalance >= 10000 && closingBalance < 20000) {
      score = 100 - ((20000 - closingBalance) / 10000) * 50;
    }

    else {
      score = 0;
    }

    const pp = score * 0.40;

    res.json({
      office_id,
      closing_balance: closingBalance.toFixed(2),
      score: score.toFixed(2),
      percentage_points: pp.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});



app.get('/above-threshold-risk/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const startLimitDate = '2025-01-04';
    const todaysDate = dayjs().format('YYYY-MM-DD');

    // ===============================
    // GET MOST RECENT LEDGER ENTRY
    // ===============================
    const [ledger] = await pool.query(`
      SELECT cash_balance, total_income
      FROM general_ledger
      WHERE office_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `, [office_id]);

    const recentLedgerEntry = ledger.length ? ledger[0] : null;

    const openingBalance = recentLedgerEntry
      ? Number(recentLedgerEntry.cash_balance)
      : 0;

    const totalIncome = recentLedgerEntry
      ? Number(recentLedgerEntry.total_income)
      : 0;

    // ===============================
    // ADVANCES
    // ===============================
    const [[advances]] = await pool.query(`
      SELECT SUM(amount) total
      FROM advances
      WHERE office_id = ?
      AND status IN ('approved','closed')
      AND date_approved BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const advancesTotal = Number(advances.total) || 0;

    // ===============================
    // ADVANCE PAYMENTS
    // ===============================
    const [[advancesPaid]] = await pool.query(`
      SELECT SUM(at.amount_paid) total
      FROM advance_transactions at
      JOIN advances a ON a.id = at.advance_id
      WHERE a.office_id = ?
      AND at.last_update_date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const advancesTotalPaid = Number(advancesPaid.total) || 0;

    // ===============================
    // EXPENSES
    // ===============================
    const [[expenses]] = await pool.query(`
      SELECT SUM(amount) total
      FROM expenses
      WHERE office_id = ?
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const expensesTotal = Number(expenses.total) || 0;

    // ===============================
    // DEPOSITS
    // ===============================
    const [[deposits]] = await pool.query(`
      SELECT SUM(amount) total
      FROM deposits
      WHERE office = ?
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const depositsTotal = Number(deposits.total) || 0;

    // ===============================
    // FULL PAYMENTS
    // ===============================
    const [[fullPayments]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND transaction_type = 'repayment'
      AND payment_apply_to = 'full_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const fullPaymentsTotal = Number(fullPayments.total) || 0;

    // ===============================
    // RELOAN PAYMENTS
    // ===============================
    const [[reloan]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND payment_apply_to = 'reloan_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const reloanedAmountTotal = Number(reloan.total) || 0;

    // ===============================
    // PART PAYMENTS
    // ===============================
    const [[partPayments]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND payment_apply_to = 'part_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const partPaymentTotal = Number(partPayments.total) || 0;

    // ===============================
    // NEW LOANS
    // ===============================
    const [[newLoans]] = await pool.query(`
      SELECT SUM(debit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND transaction_type = 'disbursement'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const newLoansTotal = Number(newLoans.total) || 0;

    // ===============================
    // NET CHANGE
    // ===============================
    const netChange =
      fullPaymentsTotal +
      reloanedAmountTotal +
      partPaymentTotal +
      advancesTotalPaid +
      totalIncome -
      (advancesTotal + expensesTotal + newLoansTotal + depositsTotal);

    const closingBalance = openingBalance + netChange;

    // ===============================
    // ABOVE THRESHOLD RISK
    // ===============================
    let score;

    if (closingBalance <= 30000) {
      score = 100;
    } else {
      const unapproved_excess = closingBalance - 30000;
      score = 100 * (1 - (unapproved_excess / closingBalance));
    }

    const pp = score * 0.30;

    res.json({
      office_id,
      closing_balance: closingBalance.toFixed(2),
      score: score.toFixed(2),
      percentage_points: pp.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});


app.get('/below-threshold-risk/:office_id', async (req, res) => {
  try {

    const { office_id } = req.params;

    if (!office_id) {
      return res.status(400).json({ message: "office_id is required" });
    }

    const startLimitDate = '2025-01-04';
    const todaysDate = dayjs().format('YYYY-MM-DD');

    // ===============================
    // GET MOST RECENT LEDGER ENTRY
    // ===============================
    const [ledger] = await pool.query(`
      SELECT cash_balance, total_income
      FROM general_ledger
      WHERE office_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `, [office_id]);

    const recentLedgerEntry = ledger.length ? ledger[0] : null;

    const openingBalance = recentLedgerEntry
      ? Number(recentLedgerEntry.cash_balance)
      : 0;

    const totalIncome = recentLedgerEntry
      ? Number(recentLedgerEntry.total_income)
      : 0;

    // ===============================
    // ADVANCES
    // ===============================
    const [[advances]] = await pool.query(`
      SELECT SUM(amount) total
      FROM advances
      WHERE office_id = ?
      AND status IN ('approved','closed')
      AND date_approved BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const advancesTotal = Number(advances.total) || 0;

    // ===============================
    // ADVANCE PAYMENTS
    // ===============================
    const [[advancesPaid]] = await pool.query(`
      SELECT SUM(at.amount_paid) total
      FROM advance_transactions at
      JOIN advances a ON a.id = at.advance_id
      WHERE a.office_id = ?
      AND at.last_update_date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const advancesTotalPaid = Number(advancesPaid.total) || 0;

    // ===============================
    // EXPENSES
    // ===============================
    const [[expenses]] = await pool.query(`
      SELECT SUM(amount) total
      FROM expenses
      WHERE office_id = ?
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const expensesTotal = Number(expenses.total) || 0;

    // ===============================
    // DEPOSITS
    // ===============================
    const [[deposits]] = await pool.query(`
      SELECT SUM(amount) total
      FROM deposits
      WHERE office = ?
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const depositsTotal = Number(deposits.total) || 0;

    // ===============================
    // FULL PAYMENTS
    // ===============================
    const [[fullPayments]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND transaction_type = 'repayment'
      AND payment_apply_to = 'full_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const fullPaymentsTotal = Number(fullPayments.total) || 0;

    // ===============================
    // RELOAN PAYMENTS
    // ===============================
    const [[reloan]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND payment_apply_to = 'reloan_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const reloanedAmountTotal = Number(reloan.total) || 0;

    // ===============================
    // PART PAYMENTS
    // ===============================
    const [[partPayments]] = await pool.query(`
      SELECT SUM(credit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND payment_apply_to = 'part_payment'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const partPaymentTotal = Number(partPayments.total) || 0;

    // ===============================
    // NEW LOANS
    // ===============================
    const [[newLoans]] = await pool.query(`
      SELECT SUM(debit) total
      FROM loan_transactions
      WHERE office_id = ?
      AND transaction_type = 'disbursement'
      AND date BETWEEN ? AND ?
    `, [office_id, startLimitDate, todaysDate]);

    const newLoansTotal = Number(newLoans.total) || 0;

    // ===============================
    // NET CHANGE
    // ===============================
    const netChange =
      fullPaymentsTotal +
      reloanedAmountTotal +
      partPaymentTotal +
      advancesTotalPaid +
      totalIncome -
      (advancesTotal + expensesTotal + newLoansTotal + depositsTotal);

    const closingBalance = openingBalance + netChange;

    // ===============================
    // BELOW THRESHOLD RISK SCORE
    // ===============================
    let score;

    if (closingBalance >= 20000) {
      score = 100;
    } else {
      score = (closingBalance / 20000) * 100;
    }

    const percentage_point = score * 0.20;

    res.json({
      office_id,
      closing_balance: closingBalance.toFixed(2),
      score: score.toFixed(2),
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});




async function calculateCashMetricsForOffice(office_id) {
  const startLimitDate = '2025-01-04';
  const todaysDate = new Date().toJSON().slice(0, 10);

  // ===============================
  // GET LAST LEDGER ENTRY
  // ===============================
  const [ledger] = await pool.query(`
    SELECT cash_balance, total_income
    FROM general_ledger
    WHERE office_id = ?
    ORDER BY created_at DESC
    LIMIT 1
  `, [office_id]);

  const recentLedgerEntry = ledger.length ? ledger[0] : null;

  const openingBalance = recentLedgerEntry
    ? Number(recentLedgerEntry.cash_balance)
    : 0;

  const totalIncome = recentLedgerEntry
    ? Number(recentLedgerEntry.total_income)
    : 0;

  // ===============================
  // ADVANCES
  // ===============================
  const [[advances]] = await pool.query(`
    SELECT SUM(amount) total
    FROM advances
    WHERE office_id = ?
    AND status IN ('approved','closed')
    AND date_approved BETWEEN ? AND ?
  `, [office_id, startLimitDate, todaysDate]);

  const advancesTotal = Number(advances.total) || 0;

  // ===============================
  // ADVANCE PAYMENTS
  // ===============================
  const [[advancesPaid]] = await pool.query(`
    SELECT SUM(at.amount_paid) total
    FROM advance_transactions at
    JOIN advances a ON a.id = at.advance_id
    WHERE a.office_id = ?
    AND at.last_update_date BETWEEN ? AND ?
  `, [office_id, startLimitDate, todaysDate]);

  const advancesTotalPaid = Number(advancesPaid.total) || 0;

  // ===============================
  // EXPENSES
  // ===============================
  const [[expenses]] = await pool.query(`
    SELECT SUM(amount) total
    FROM expenses
    WHERE office_id = ?
    AND date BETWEEN ? AND ?
  `, [office_id, startLimitDate, todaysDate]);

  const expensesTotal = Number(expenses.total) || 0;

  // ===============================
  // DEPOSITS
  // ===============================
  const [[deposits]] = await pool.query(`
    SELECT SUM(amount) total
    FROM deposits
    WHERE office = ?
    AND date BETWEEN ? AND ?
  `, [office_id, startLimitDate, todaysDate]);

  const depositsTotal = Number(deposits.total) || 0;

  // ===============================
  // FULL PAYMENTS
  // ===============================
  const [[fullPayments]] = await pool.query(`
    SELECT SUM(credit) total
    FROM loan_transactions
    WHERE office_id = ?
    AND transaction_type = 'repayment'
    AND payment_apply_to = 'full_payment'
    AND date BETWEEN ? AND ?
  `, [office_id, startLimitDate, todaysDate]);

  const fullPaymentsTotal = Number(fullPayments.total) || 0;

  // ===============================
  // RELOAN PAYMENTS
  // ===============================
  const [[reloan]] = await pool.query(`
    SELECT SUM(credit) total
    FROM loan_transactions
    WHERE office_id = ?
    AND payment_apply_to = 'reloan_payment'
    AND date BETWEEN ? AND ?
  `, [office_id, startLimitDate, todaysDate]);

  const reloanedAmountTotal = Number(reloan.total) || 0;

  // ===============================
  // PART PAYMENTS
  // ===============================
  const [[partPayments]] = await pool.query(`
    SELECT SUM(credit) total
    FROM loan_transactions
    WHERE office_id = ?
    AND payment_apply_to = 'part_payment'
    AND date BETWEEN ? AND ?
  `, [office_id, startLimitDate, todaysDate]);

  const partPaymentTotal = Number(partPayments.total) || 0;

  // ===============================
  // NEW LOANS
  // ===============================
  const [[newLoans]] = await pool.query(`
    SELECT SUM(debit) total
    FROM loan_transactions
    WHERE office_id = ?
    AND transaction_type = 'disbursement'
    AND date BETWEEN ? AND ?
  `, [office_id, startLimitDate, todaysDate]);

  const newLoansTotal = Number(newLoans.total) || 0;

   // ===============================
   // NET CHANGE
   // ===============================
   const netChange =
     fullPaymentsTotal +
     reloanedAmountTotal +
     partPaymentTotal +
     advancesTotalPaid +
     totalIncome +
     depositsTotal -
     (advancesTotal + expensesTotal + newLoansTotal);

  const closingBalance = openingBalance + netChange;

  return {
    closingBalance
  };
}

app.get('/cash-position-score/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: "0.00",
        percentage_points: "0.00"
      });
    }

    let scores = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      let score = 0;

      if (closingBalance >= 20000 && closingBalance <= 30000) {
        score = 100;
      } else if (closingBalance > 30000 && closingBalance <= 50000) {
        score = 100 - ((closingBalance - 30000) / 20000) * 40;
      } else if (closingBalance >= 10000 && closingBalance < 20000) {
        score = 100 - ((20000 - closingBalance) / 10000) * 50;
      } else {
        score = 0;
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score =
      scores.reduce((sum, score) => sum + score, 0) / (scores.length || 1);

    const pp = average_score * 0.40;

    res.json({
      province_id,
      offices_count: scores.length,
      average_score: average_score.toFixed(2),
      percentage_points: pp.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});

//district
app.get('/cash-position-score/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: "0.00",
        percentage_points: "0.00"
      });
    }

    let scores = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      let score = 0;

      if (closingBalance >= 20000 && closingBalance <= 30000) {
        score = 100;
      } else if (closingBalance > 30000 && closingBalance <= 50000) {
        score = 100 - ((closingBalance - 30000) / 20000) * 40;
      } else if (closingBalance >= 10000 && closingBalance < 20000) {
        score = 100 - ((20000 - closingBalance) / 10000) * 50;
      } else {
        score = 0;
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score =
      scores.reduce((sum, score) => sum + score, 0) / (scores.length || 1);

    const pp = average_score * 0.40;

    res.json({
      district_id,
      offices_count: scores.length,
      average_score: average_score.toFixed(2),
      percentage_points: pp.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});


app.get('/cash-position-score/company', async (req, res) => {
  try {
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE id != 67
    `);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: "0.00",
        percentage_points: "0.00"
      });
    }

    let branchMetrics = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      // Cash Position Score (40%)
      let cashPosScore = 0;
      if (closingBalance >= 20000 && closingBalance <= 30000) {
        cashPosScore = 100;
      } else if (closingBalance > 30000 && closingBalance <= 50000) {
        const excess = closingBalance - 30000;
        const penalty = (excess / 20000) * 40;
        cashPosScore = 100 - penalty;
      } else if (closingBalance >= 10000 && closingBalance < 20000) {
        const shortfall = 20000 - closingBalance;
        const penalty = (shortfall / 10000) * 50;
        cashPosScore = 100 - penalty;
      } else {
        cashPosScore = 0;
      }
      if (cashPosScore < 0) cashPosScore = 0;

      // Above-Threshold Risk (30%)
      // Assuming no approval system yet, so all excess is unapproved
      let aboveRiskScore = 100;
      if (closingBalance > 30000) {
        const excess = closingBalance - 30000;
        const unapprovedRatio = excess / closingBalance;
        aboveRiskScore = 100 * (1 - unapprovedRatio);
      }

      // Below-Threshold Risk (20%)
      let belowRiskScore = 100;
      if (closingBalance < 20000) {
        belowRiskScore = (closingBalance / 20000) * 100;
        if (belowRiskScore > 100) belowRiskScore = 100;
      }

      // Approved Exception Ratio (10%)
      // Assuming no approvals, so if excess >0, score=0, else 100
      let approvalRatioScore = 100;
      if (closingBalance > 30000) {
        approvalRatioScore = 0;
      }

      branchMetrics.push({
        cashPos: cashPosScore,
        above: aboveRiskScore,
        below: belowRiskScore,
        approval: approvalRatioScore
      });
    }

    // Calculate averages
    const avgCashPos = branchMetrics.reduce((sum, m) => sum + m.cashPos, 0) / branchMetrics.length;
    const avgAbove = branchMetrics.reduce((sum, m) => sum + m.above, 0) / branchMetrics.length;
    const avgBelow = branchMetrics.reduce((sum, m) => sum + m.below, 0) / branchMetrics.length;
    const avgApproval = branchMetrics.reduce((sum, m) => sum + m.approval, 0) / branchMetrics.length;

    // CLMI = weighted average
    const clmi = avgCashPos * 0.4 + avgAbove * 0.3 + avgBelow * 0.2 + avgApproval * 0.1;

    // Percentage points = cash position contribution
    const pp = avgCashPos * 0.4;

    res.json({
      offices_count: branchMetrics.length,
      average_score: clmi.toFixed(2),
      percentage_points: pp.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});


app.get('/above-threshold-risk/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: "0.00",
        percentage_points: "0.00"
      });
    }

    let scores = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      let score;

      if (closingBalance <= 30000) {
        score = 100;
      } else {
        const unapproved_excess = closingBalance - 30000;
        score = 100 * (1 - (unapproved_excess / closingBalance));
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score =
      scores.reduce((sum, score) => sum + score, 0) / (scores.length || 1);

    const pp = average_score * 0.30;

    res.json({
      province_id,
      offices_count: scores.length,
      average_score: average_score.toFixed(2),
      percentage_points: pp.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});

//district
app.get('/above-threshold-risk/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: "0.00",
        percentage_points: "0.00"
      });
    }

    let scores = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      let score;

      if (closingBalance <= 30000) {
        score = 100;
      } else {
        const unapproved_excess = closingBalance - 30000;
        score = 100 * (1 - (unapproved_excess / closingBalance));
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score =
      scores.reduce((sum, score) => sum + score, 0) / (scores.length || 1);

    const pp = average_score * 0.30;

    res.json({
      district_id,
      offices_count: scores.length,
      average_score: average_score.toFixed(2),
      percentage_points: pp.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});

app.get('/above-threshold-risk/company', async (req, res) => {
  try {
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE id != 67
    `);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: "0.00",
        percentage_points: "0.00"
      });
    }

    let scores = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      let score;

      if (closingBalance <= 30000) {
        score = 100;
      } else {
        const unapproved_excess = closingBalance - 30000;
        score = 100 * (1 - (unapproved_excess / closingBalance));
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score =
      scores.reduce((sum, score) => sum + score, 0) / (scores.length || 1);

    const pp = average_score * 0.30;

    res.json({
      offices_count: scores.length,
      average_score: average_score.toFixed(2),
      percentage_points: pp.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});



app.get('/below-threshold-risk/province/:province_id', async (req, res) => {
  try {
    const { province_id } = req.params;

    if (!province_id) {
      return res.status(400).json({ message: "province_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE province_id = ?
    `, [province_id]);

    if (!offices.length) {
      return res.json({
        province_id,
        offices_count: 0,
        average_score: "0.00",
        percentage_point: "0.00"
      });
    }

    let scores = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      let score;

      if (closingBalance >= 20000) {
        score = 100;
      } else {
        score = (closingBalance / 20000) * 100;
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score =
      scores.reduce((sum, score) => sum + score, 0) / (scores.length || 1);

    const percentage_point = average_score * 0.20;

    res.json({
      province_id,
      offices_count: scores.length,
      average_score: average_score.toFixed(2),
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});

//district
app.get('/below-threshold-risk/district/:district_id', async (req, res) => {
  try {
    const { district_id } = req.params;

    if (!district_id) {
      return res.status(400).json({ message: "district_id is required" });
    }

    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE district_id = ?
    `, [district_id]);

    if (!offices.length) {
      return res.json({
        district_id,
        offices_count: 0,
        average_score: "0.00",
        percentage_point: "0.00"
      });
    }

    let scores = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      let score;

      if (closingBalance >= 20000) {
        score = 100;
      } else {
        score = (closingBalance / 20000) * 100;
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score =
      scores.reduce((sum, score) => sum + score, 0) / (scores.length || 1);

    const percentage_point = average_score * 0.20;

    res.json({
      district_id,
      offices_count: scores.length,
      average_score: average_score.toFixed(2),
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});


app.get('/below-threshold-risk/company', async (req, res) => {
  try {
    const [offices] = await pool.query(`
      SELECT id
      FROM offices
      WHERE id != 67
    `);

    if (!offices.length) {
      return res.json({
        offices_count: 0,
        average_score: "0.00",
        percentage_point: "0.00"
      });
    }

    let scores = [];

    for (const office of offices) {
      const { closingBalance } = await calculateCashMetricsForOffice(office.id);

      let score;

      if (closingBalance >= 20000) {
        score = 100;
      } else {
        score = (closingBalance / 20000) * 100;
      }

      if (score < 0) score = 0;

      scores.push(score);
    }

    const average_score =
      scores.reduce((sum, score) => sum + score, 0) / (scores.length || 1);

    const percentage_point = average_score * 0.20;

    res.json({
      offices_count: scores.length,
      average_score: average_score.toFixed(2),
      percentage_point: percentage_point.toFixed(2)
    });

  } catch (error) {
    console.error(error);
    res.sendStatus(500);
  }
});



// Helper function to format currency
function formatCurrency(value) {
    if (value >= 1000000) {
        return `K${(value / 1000000).toFixed(1)}M`;
    } else if (value >= 1000) {
        return `K${(value / 1000).toFixed(0)}K`;
    } else {
        return `K${value}`;
    }
}

/**
 * GET /user-tiers/:userId
 * Get user tier information including current tier, next tier, benefits, and historical tiers
 */
app.get('/user-tiers/:userId', async (req, res) => {
    try {
        const { userId } = req.params;

        // Get current user tier from user_tiers table
        const [userTierResult] = await pool.query(`
            SELECT ut.*, td.* 
            FROM user_tiers ut
            JOIN tier_definitions td ON ut.tier_id = td.id
            WHERE ut.user_id = ?
                AND ut.effective_to IS NULL
                AND td.is_active = 1
            ORDER BY ut.effective_from DESC
            LIMIT 1
        `, [userId]);

        // If user has no tier assigned, assign initial tier
        if (userTierResult.length === 0) {
            return await assignInitialTier(userId, res);
        }

        const currentUserTier = userTierResult[0];
        const tierId = currentUserTier.tier_id;

        // Get next tier
        const [nextTierResult] = await pool.query(`
            SELECT * 
            FROM tier_definitions 
            WHERE minimum_portfolio_value > ?
                AND is_active = 1
            ORDER BY minimum_portfolio_value ASC
            LIMIT 1
        `, [currentUserTier.minimum_portfolio_value]);

        // Get benefits for current tier
        const [benefitsResult] = await pool.query(`
            SELECT * 
            FROM tier_benefits 
            WHERE tier_id = ?
                AND (effective_to IS NULL OR effective_to > NOW())
            ORDER BY benefit_type
        `, [tierId]);

        // Get historical tiers
        const [historicalTiersResult] = await pool.query(`
            SELECT ut.tier_id, td.name as tier_name, ut.effective_from, ut.effective_to
            FROM user_tiers ut
            JOIN tier_definitions td ON ut.tier_id = td.id
            WHERE ut.user_id = ?
            ORDER BY ut.effective_from DESC
        `, [userId]);

        // Calculate progress to next tier
        let progressPercentage = 0;
        let nextTierRequirement = null;
        
        if (nextTierResult.length > 0) {
            const nextTier = nextTierResult[0];
            nextTierRequirement = nextTier.minimum_portfolio_value;
            
            // Calculate progress percentage towards next tier
            const currentTierMin = currentUserTier.minimum_portfolio_value;
            const portfolioValue = currentUserTier.current_portfolio_value;
            
            if (nextTier.minimum_portfolio_value > 0) {
                progressPercentage = Math.min(
                    100,
                    Math.round((portfolioValue / nextTier.minimum_portfolio_value) * 100)
                );
            }
        }

        // Prepare response data
        const responseData = {
            user_id: parseInt(userId),
            current_tier: {
                id: currentUserTier.tier_id,
                name: currentUserTier.name,
                description: currentUserTier.description,
                tier_range: currentUserTier.tier_range,
                minimum_portfolio_value: parseFloat(currentUserTier.minimum_portfolio_value),
                badge_color: currentUserTier.badge_color,
                text_color: currentUserTier.text_color
            },
            next_tier: nextTierResult.length > 0 ? {
                id: nextTierResult[0].id,
                name: nextTierResult[0].name,
                minimum_portfolio_value: parseFloat(nextTierResult[0].minimum_portfolio_value)
            } : null,
            portfolio_summary: {
                current_value: parseFloat(currentUserTier.current_portfolio_value),
                current_formatted: formatCurrency(currentUserTier.current_portfolio_value),
                required_for_next_tier: nextTierRequirement ? parseFloat(nextTierRequirement) : null,
                required_formatted: nextTierRequirement ? formatCurrency(nextTierRequirement) : null,
                progress_percentage: progressPercentage
            },
            benefits: benefitsResult.map(benefit => ({
                benefit_type: benefit.benefit_type,
                description: benefit.description,
                value: benefit.value
            })),
            historical_tiers: historicalTiersResult.map(tier => ({
                tier_id: tier.tier_id,
                tier_name: tier.tier_name,
                effective_from: tier.effective_from ? tier.effective_from.toISOString().split('T')[0] : null,
                effective_to: tier.effective_to ? tier.effective_to.toISOString().split('T')[0] : null
            }))
        };

        return res.json({
            success: true,
            data: responseData
        });

    } catch (error) {
        console.error('Error fetching user tier:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch user tier data'
        });
    }
});

/**
 * Helper function to assign initial tier to a user
 */
async function assignInitialTier(userId, res) {
    try {
        // Check if user exists
        const [userResult] = await pool.query("SELECT * FROM users WHERE id = ? AND status = 'active'", [userId]);
        
        if (userResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Get the base tier (minimum_portfolio_value = 0)
        const [baseTierResult] = await pool.query(`
            SELECT * FROM tier_definitions 
            WHERE minimum_portfolio_value = 0 
                AND is_active = 1
            LIMIT 1
        `);

        if (baseTierResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No active base tier found'
            });
        }

        const baseTier = baseTierResult[0];

        // Create user_tier record
        await pool.query(`
            INSERT INTO user_tiers 
            (user_id, tier_id, effective_from, current_portfolio_value, progress_percentage)
            VALUES (?, ?, NOW(), 0, 0)
        `, [userId, baseTier.id]);

        // Get benefits for base tier
        const [benefitsResult] = await pool.query(`
            SELECT * 
            FROM tier_benefits 
            WHERE tier_id = ?
                AND (effective_to IS NULL OR effective_to > NOW())
            ORDER BY benefit_type
        `, [baseTier.id]);

        // Get next tier after base
        const [nextTierResult] = await pool.query(`
            SELECT * 
            FROM tier_definitions 
            WHERE minimum_portfolio_value > ?
                AND is_active = 1
            ORDER BY minimum_portfolio_value ASC
            LIMIT 1
        `, [baseTier.minimum_portfolio_value]);

        return res.json({
            success: true,
            data: {
                user_id: parseInt(userId),
                current_tier: {
                    id: baseTier.id,
                    name: baseTier.name,
                    description: baseTier.description,
                    tier_range: baseTier.tier_range,
                    minimum_portfolio_value: parseFloat(baseTier.minimum_portfolio_value),
                    badge_color: baseTier.badge_color,
                    text_color: baseTier.text_color
                },
                next_tier: nextTierResult.length > 0 ? {
                    id: nextTierResult[0].id,
                    name: nextTierResult[0].name,
                    minimum_portfolio_value: parseFloat(nextTierResult[0].minimum_portfolio_value)
                } : null,
                portfolio_summary: {
                    current_value: 0,
                    current_formatted: 'K0',
                    required_for_next_tier: nextTierResult.length > 0 ? parseFloat(nextTierResult[0].minimum_portfolio_value) : null,
                    required_formatted: nextTierResult.length > 0 ? formatCurrency(nextTierResult[0].minimum_portfolio_value) : null,
                    progress_percentage: 0
                },
                benefits: benefitsResult.map(benefit => ({
                    benefit_type: benefit.benefit_type,
                    description: benefit.description,
                    value: benefit.value
                })),
                historical_tiers: []
            }
        });
    } catch (error) {
        console.error('Error assigning initial tier:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to assign initial tier'
        });
    }
}

/**
 * PUT /user-tiers/:userId/portfolio
 * Update user portfolio value and check for tier upgrade
 */
app.put('/user-tiers/:userId/portfolio', async (req, res) => {
    try {
        const { userId } = req.params;
        const { portfolio_value } = req.body;

        // Validation
        if (portfolio_value === undefined || portfolio_value === null) {
            return res.status(400).json({
                success: false,
                message: 'portfolio_value is required'
            });
        }

        const newPortfolioValue = parseFloat(portfolio_value);

        // Get current user tier
        const [currentUserTierResult] = await pool.query(`
            SELECT ut.*, td.name, td.minimum_portfolio_value, td.order_index
            FROM user_tiers ut
            JOIN tier_definitions td ON ut.tier_id = td.id
            WHERE ut.user_id = ?
                AND ut.effective_to IS NULL
                AND td.is_active = 1
            ORDER BY ut.effective_from DESC
            LIMIT 1
        `, [userId]);

        if (currentUserTierResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User has no tier assigned'
            });
        }

        const currentUserTier = currentUserTierResult[0];
        const oldPortfolioValue = parseFloat(currentUserTier.current_portfolio_value);

        // Find appropriate tier for new portfolio value
        const [appropriateTierResult] = await pool.query(`
            SELECT * 
            FROM tier_definitions 
            WHERE minimum_portfolio_value <= ?
                AND is_active = 1
            ORDER BY minimum_portfolio_value DESC
            LIMIT 1
        `, [newPortfolioValue]);

        const appropriateTier = appropriateTierResult[0];

        // Get next tier for progress calculation
        const [nextTierResult] = await pool.query(`
            SELECT * 
            FROM tier_definitions 
            WHERE minimum_portfolio_value > ?
                AND is_active = 1
            ORDER BY minimum_portfolio_value ASC
            LIMIT 1
        `, [appropriateTier.minimum_portfolio_value]);

        // Calculate progress percentage
        let progressPercentage = 0;
        let nextTierRequirement = null;
        
        if (nextTierResult.length > 0) {
            nextTierRequirement = nextTierResult[0].minimum_portfolio_value;
            progressPercentage = Math.min(
                100,
                Math.round((newPortfolioValue / nextTierRequirement) * 100)
            );
        }

        // Check if tier upgrade is needed
        let tierUpgraded = false;
        let newTierId = currentUserTier.tier_id;

        if (appropriateTier.id !== currentUserTier.tier_id) {
            tierUpgraded = true;
            newTierId = appropriateTier.id;

            // Close current tier record
            await pool.query(`
                UPDATE user_tiers 
                SET effective_to = NOW() 
                WHERE user_id = ? 
                    AND tier_id = ? 
                    AND effective_to IS NULL
            `, [userId, currentUserTier.tier_id]);

            // Create new tier record
            await pool.query(`
                INSERT INTO user_tiers 
                (user_id, tier_id, effective_from, current_portfolio_value, next_tier_requirement, progress_percentage)
                VALUES (?, ?, NOW(), ?, ?, ?)
            `, [userId, appropriateTier.id, newPortfolioValue, nextTierRequirement, progressPercentage]);
        } else {
            // Just update portfolio value
            await pool.query(`
                UPDATE user_tiers 
                SET current_portfolio_value = ?, 
                    next_tier_requirement = ?, 
                    progress_percentage = ?,
                    last_updated = NOW()
                WHERE user_id = ? 
                    AND tier_id = ? 
                    AND effective_to IS NULL
            `, [newPortfolioValue, nextTierRequirement, progressPercentage, userId, currentUserTier.tier_id]);
        }

        return res.json({
            success: true,
            message: 'Portfolio value updated successfully',
            data: {
                user_id: parseInt(userId),
                old_portfolio_value: oldPortfolioValue,
                new_portfolio_value: newPortfolioValue,
                tier_upgraded: tierUpgraded,
                current_tier: {
                    id: appropriateTier.id,
                    name: appropriateTier.name,
                    minimum_portfolio_value: parseFloat(appropriateTier.minimum_portfolio_value),
                    progress_percentage: progressPercentage
                },
                next_tier: nextTierResult.length > 0 ? {
                    id: nextTierResult[0].id,
                    name: nextTierResult[0].name,
                    minimum_portfolio_value: parseFloat(nextTierResult[0].minimum_portfolio_value),
                    remaining_to_next_tier: Math.max(0, parseFloat(nextTierResult[0].minimum_portfolio_value) - newPortfolioValue)
                } : null
            }
        });

    } catch (error) {
        console.error('Error updating portfolio value:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to update portfolio value'
        });
    }
});


// API endpoint to get audit logs with loan and client information
app.get('/audit-logs/:user_id', async (req, res) => {
    try {
        const { user_id } = req.params;
        
        // Query to join audit logs with loans, clients and loan transactions
        const query = `
            SELECT 
                al.id as audit_log_id,
                al.name as audit_name,
                al.module as audit_module,
                al.action as audit_action,
                
                l.id as loan_id,
                l.client_id as loan_client_id,
                l.office_id as loan_office_id,
                l.principal as loan_principal,
                l.status as loan_status,
                l.created_at as loan_created_at,
                
                c.id as client_id,
                c.first_name as client_first_name,
                c.last_name as client_last_name,
                
                lt.id as loan_transaction_id,
                lt.transaction_type as loan_transaction_type,
                lt.credit as loan_transaction_amount,
                lt.created_at as loan_transaction_created_at
            
            FROM audit_trail al
              LEFT JOIN loans l ON al.user_id = l.loan_officer_id
              LEFT JOIN clients c ON l.client_id = c.id
              LEFT JOIN loan_transactions lt ON l.id = lt.loan_id
            WHERE al.user_id = ?
            ORDER BY al.created_at DESC
        `;
        
        const [results] = await pool.query(query, [user_id]);
        
        // Convert to array
        const auditLogsArray = Object.values(results);
        
        res.json({
            success: true,
            user_id: parseInt(user_id),
            total_audit_logs: auditLogsArray.length,
            data: auditLogsArray
        });
        
    } catch (err) {
        console.log(err);
        res.status(500).json({ 
            error: "Failed to fetch audit logs", 
            message: err.message 
        });
    }
});

/**
 * GET /month1-default-rate
 * Calculate Month-1 Default Rate for a branch/office
 * 
 * Query Parameters:
 * - office_id (required): Branch office ID
 * - period_start (optional): Start date for the period (YYYY-MM-DD)
 * - period_end (optional): End date for the period (YYYY-MM-DD)
 * 
 * Formula: (Number of Loans Defaulted in Month 1 / Total Loans Disbursed in the Period) × 100
 */
app.get('/month1-default-rate', async (req, res) => {
    try {
        const { office_id, period_start, period_end } = req.query;

        // Validation
        if (!office_id) {
            return res.status(400).json({
                success: false,
                error: "office_id is required"
            });
        }

        // Set default period from 24th of previous month to 24th of current month
        const today = new Date();
        const defaultStartDate = new Date(today.getFullYear(), today.getMonth() - 1, 24);
        const defaultEndDate = new Date(today.getFullYear(), today.getMonth(), 24);
        
        const startDate = period_start || defaultStartDate.toISOString().split('T')[0];
        const endDate = period_end || defaultEndDate.toISOString().split('T')[0];
        // Calculate previous period for trend comparison (24th two months ago to 24th previous month)
        const prevDefaultStartDate = new Date(today.getFullYear(), today.getMonth() - 2, 24);
        const prevDefaultEndDate = new Date(today.getFullYear(), today.getMonth() - 1, 24);
        const prevStartDate = prevDefaultStartDate.toISOString().split('T')[0];
        const prevEndDate = prevDefaultEndDate.toISOString().split('T')[0];

        const [currentTotalResult] = await pool.query(`
            SELECT
                COUNT(*) AS total_disbursed
            FROM loans l
            WHERE l.office_id = ?
              AND l.disbursement_date BETWEEN ? AND ?
              AND l.status = 'disbursed'
        `, [office_id, startDate, endDate]);

        const [currentDefaultedResult] = await pool.query(`
            SELECT
                COUNT(*) AS defaulted_in_month1
            FROM loans l
            WHERE l.office_id = ?
            AND l.expected_first_repayment_date <= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
            AND l.disbursement_date BETWEEN ? AND ?
            AND l.status = 'disbursed'
        `, [office_id, startDate, endDate]);

                const [prevTotalResult] = await pool.query(`
            SELECT
                COUNT(*) AS total_disbursed
            FROM loans l
            WHERE l.office_id = ?
              AND l.disbursement_date BETWEEN ? AND ?
              AND l.status = 'disbursed'
        `, [office_id, prevStartDate, prevEndDate]);

        const [prevDefaultedResult] = await pool.query(`
            SELECT
                COUNT(*) AS defaulted_in_month1
            FROM loans l
            WHERE l.office_id = ?
              AND l.expected_first_repayment_date <= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
              AND l.disbursement_date BETWEEN ? AND ?
              AND l.status = 'disbursed'
        `, [office_id, prevStartDate, prevEndDate]);

        // Calculate rates
        const currentTotal = currentTotalResult[0].total_disbursed || 0;
        const currentDefaults = currentDefaultedResult[0].defaulted_in_month1 || 0;
        const currentRate = currentTotal > 0 ? ((currentDefaults / currentTotal) * 100).toFixed(2) : 0;

        const prevTotal = prevTotalResult[0].total_disbursed || 0;
        const prevDefaults = prevDefaultedResult[0].defaulted_in_month1 || 0;
        const prevRate = prevTotal > 0 ? ((prevDefaults / prevTotal) * 100).toFixed(2) : 0;

        // Calculate change from last month
        const changeFromLastMonth = (parseFloat(currentRate) - parseFloat(prevRate)).toFixed(2);
        const trendDirection = parseFloat(changeFromLastMonth) < 0 ? 'decrease' : 
                               parseFloat(changeFromLastMonth) > 0 ? 'increase' : 'no_change';

        // Get detailed breakdown of defaulted loans
        const [defaultedLoansDetails] = await pool.query(`
            SELECT
                l.id AS loan_id,
                l.account_number,
                l.principal,
                l.disbursement_date,
                l.status,
                c.first_name AS client_first_name,
                c.last_name AS client_last_name,
                c.mobile AS client_mobile,
                DATEDIFF(CURDATE(), l.disbursement_date) AS days_since_disbursement,
                DATEDIFF(CURDATE(), l.expected_first_repayment_date) AS days_to_default
            FROM loans l
            LEFT JOIN clients c ON l.client_id = c.id
            WHERE l.office_id = ?
              AND l.disbursement_date BETWEEN ? AND ?
              AND l.expected_first_repayment_date <= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
              AND l.status = 'disbursed'
            ORDER BY l.disbursement_date DESC
        `, [office_id, startDate, endDate]);

        // Response
        return res.json({
            success: true,
            data: {
                metric: "Month-1 Default Rate",
                office_id: parseInt(office_id),
                period: {
                    start_date: startDate,
                    end_date: endDate
                },
                current_period: {
                    total_disbursed: currentTotal,
                    defaulted_in_month1: currentDefaults,
                    default_rate: parseFloat(currentRate),
                    formatted_rate: `${currentRate}%`
                },
                previous_period: {
                    start_date: prevStartDate,
                    end_date: prevEndDate,
                    total_disbursed: prevTotal,
                    defaulted_in_month1: prevDefaults,
                    default_rate: parseFloat(prevRate),
                    formatted_rate: `${prevRate}%`
                },
                trend: {
                    change_from_last_month: parseFloat(changeFromLastMonth),
                    direction: trendDirection,
                    formatted_change: `${changeFromLastMonth > 0 ? '+' : ''}${changeFromLastMonth}% from last month`,
                    improvement: parseFloat(changeFromLastMonth) < 0
                },
                benchmark: {
                    target_rate: 3.0,
                    status: parseFloat(currentRate) <= 3.0 ? 'on_target' : 'above_target',
                    variance_from_target: (parseFloat(currentRate) - 3.0).toFixed(2)
                },
                defaulted_loans: defaultedLoansDetails
            }
        });

    } catch (err) {
        console.error('Error calculating Month-1 Default Rate:', err);
        return res.status(500).json({
            success: false,
            error: "Failed to calculate Month-1 Default Rate",
            message: err.message
        });
    }
});

/**
 * GET /collections-rate
 * Calculate Collections Rate for a branch/office
 * 
 * Query Parameters:
 * - office_id (required): Branch office ID
 * - period_start (optional): Start date for the period (YYYY-MM-DD)
 * - period_end (optional): End date for the period (YYYY-MM-DD)
 * - target_rate (optional): Target collections rate (default: 93.0)
 * 
 * Formula: Collections Rate = (Total Amount Collected / Total Amount Due for Collection) × 100
 */
app.get('/collections-rate', async (req, res) => {
    try {
        const { office_id, period_start, period_end, target_rate } = req.query;

        // Validation
        if (!office_id) {
            return res.status(400).json({
                success: false,
                error: "office_id is required"
            });
        }

        // Set default period to current month if not provided
        const today = new Date();
        const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const currentMonthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        
        const startDate = period_start || currentMonthStart.toISOString().split('T')[0];
        const endDate = period_end || currentMonthEnd.toISOString().split('T')[0];
        const targetRate = parseFloat(target_rate) || 93.0;

        // Calculate previous period for trend comparison
        const prevMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
        const prevStartDate = prevMonthStart.toISOString().split('T')[0];
        const prevEndDate = prevMonthEnd.toISOString().split('T')[0];

        // Get collected amounts - separate query to avoid GROUP BY issues
        const [collectedResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(lt.principal + lt.interest + lt.fee + lt.penalty), 0) AS total_collected,
                COUNT(DISTINCT lt.loan_id) AS loans_with_payments
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.created_at BETWEEN ? AND ?
              AND lt.reversed = 0
              AND lt.status = 'approved'
              AND l.status IN ('disbursed', 'closed', 'paid')
        `, [office_id, startDate, endDate]);

        // Get expected amounts - separate query
        const [expectedResultMain] = await pool.query(`
            SELECT
                COALESCE(SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived), 0) AS total_expected,
                COUNT(*) AS loans_with_due
            FROM loans l
            WHERE l.office_id = ?
              AND l.disbursement_date BETWEEN ? AND ?
              AND l.status = 'disbursed'
        `, [office_id, startDate, endDate]);

        // Query for previous period (for trend comparison)
        const [prevCollectedResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(lt.principal + lt.interest + lt.fee + lt.penalty), 0) AS total_collected
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.created_at BETWEEN ? AND ?
              AND lt.reversed = 0
              AND lt.status = 'approved'
              AND l.status IN ('disbursed', 'closed', 'paid')
        `, [office_id, prevStartDate, prevEndDate]);

        const [prevExpectedResult] = await pool.query(`
            SELECT
                COALESCE(SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived), 0) AS total_expected
            FROM loans l
            WHERE l.office_id = ?
              AND l.disbursement_date BETWEEN ? AND ?
              AND l.status = 'disbursed'
        `, [office_id, prevStartDate, prevEndDate]);

        // Alternative calculation using derived fields (more accurate)
        const [derivedResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(
                    lt.principal_derived + lt.interest_derived + lt.fees_derived + lt.penalty_derived
                ), 0) AS total_collected_derived,
                COUNT(DISTINCT lt.id) AS transaction_count
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.date BETWEEN ? AND ?
              AND lt.reversed = 0
              AND lt.status = 'approved'
        `, [office_id, startDate, endDate]);

        // Get expected collections from repayment schedules
        const [expectedResult] = await pool.query(`
            SELECT
                COALESCE(SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived), 0) AS total_expected,
                COALESCE(SUM(l.principal_derived), 0) AS principal_expected,
                COALESCE(SUM(l.interest_derived), 0) AS interest_expected,
                COALESCE(SUM(l.fees_derived), 0) AS fees_expected,
                COALESCE(SUM(l.penalty_derived), 0) AS penalty_expected,
                COUNT(*) AS loans_with_due,
                COUNT(*) AS total_installments
            FROM loans l
            WHERE l.office_id = ?
              AND l.disbursement_date BETWEEN ? AND ?
              AND l.status = 'disbursed'
            `, [office_id, startDate, endDate]);

        // Get collected amounts breakdown
        const [collectedBreakdown] = await pool.query(`
            SELECT 
                COALESCE(SUM(lt.principal), 0) AS principal_collected,
                COALESCE(SUM(lt.interest), 0) AS interest_collected,
                COALESCE(SUM(lt.fee), 0) AS fees_collected,
                COALESCE(SUM(lt.penalty), 0) AS penalty_collected,
                COUNT(DISTINCT lt.loan_id) AS loans_collected,
                COUNT(*) AS payment_count
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.date BETWEEN ? AND ?
              AND lt.reversed = 0
              AND lt.status = 'approved'
        `, [office_id, startDate, endDate]);

        // Calculate rates using the separate query results
        const currentCollected = parseFloat(collectedResult[0].total_collected) || 0;
        const currentExpected = parseFloat(expectedResultMain[0].total_expected) || 0;
        const currentRate = currentExpected > 0 ? ((currentCollected / currentExpected) * 100).toFixed(2) : 0;

        const prevCollected = parseFloat(prevCollectedResult[0].total_collected) || 0;
        const prevExpected = parseFloat(prevExpectedResult[0].total_expected) || 0;
        const prevRate = prevExpected > 0 ? ((prevCollected / prevExpected) * 100).toFixed(2) : 0;

        // Calculate change from target
        const changeFromTarget = (parseFloat(currentRate) - targetRate).toFixed(2);
        const changeFromLastMonth = (parseFloat(currentRate) - parseFloat(prevRate)).toFixed(2);

        // Determine performance status
        let performanceStatus = 'on_target';
        if (parseFloat(currentRate) >= targetRate + 2) {
            performanceStatus = 'exceeding_target';
        } else if (parseFloat(currentRate) < targetRate - 5) {
            performanceStatus = 'below_target';
        } else if (parseFloat(currentRate) < targetRate) {
            performanceStatus = 'near_target';
        }

        // Get daily collections trend for the period
        const [dailyTrend] = await pool.query(`
            SELECT 
                lt.date,
                SUM(lt.principal + lt.interest + lt.fee + lt.penalty) AS daily_collected,
                COUNT(*) AS payment_count
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.date BETWEEN ? AND ?
              AND lt.reversed = 0
              AND lt.status = 'approved'
            GROUP BY lt.date
            ORDER BY lt.date DESC
        `, [office_id, startDate, endDate]);

        // Get top performing loan officers for collections
        const [officerPerformance] = await pool.query(`
            SELECT
                u.id AS officer_id,
                CONCAT(u.first_name, ' ', u.last_name) AS officer_name,
                COUNT(DISTINCT lt.loan_id) AS loans_collected,
                SUM(lt.principal + lt.interest + lt.fee + lt.penalty) AS total_collected
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            JOIN users u ON l.loan_officer_id = u.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.date BETWEEN ? AND ?
              AND lt.reversed = 0
              AND lt.status = 'approved'
            GROUP BY u.id, u.first_name, u.last_name
            ORDER BY total_collected DESC
            LIMIT 10
        `, [office_id, startDate, endDate]);

        // Response
        return res.json({
            success: true,
            data: {
                metric: "Collections Rate",
                office_id: parseInt(office_id),
                period: {
                    start_date: startDate,
                    end_date: endDate
                },
                current_period: {
                    total_collected: currentCollected,
                    total_expected: currentExpected,
                    collection_rate: parseFloat(currentRate),
                    formatted_rate: `${currentRate}%`,
                    loans_with_payments: collectedResult[0].loans_with_payments,
                    loans_with_due: expectedResultMain[0].loans_with_due
                },
                previous_period: {
                    start_date: prevStartDate,
                    end_date: prevEndDate,
                    total_collected: prevCollected,
                    total_expected: prevExpected,
                    collection_rate: parseFloat(prevRate),
                    formatted_rate: `${prevRate}%`
                },
                breakdown: {
                    principal: {
                        collected: parseFloat(collectedBreakdown[0].principal_collected) || 0,
                        expected: parseFloat(expectedResult[0].principal_expected) || 0
                    },
                    interest: {
                        collected: parseFloat(collectedBreakdown[0].interest_collected) || 0,
                        expected: parseFloat(expectedResult[0].interest_expected) || 0
                    },
                    fees: {
                        collected: parseFloat(collectedBreakdown[0].fees_collected) || 0,
                        expected: parseFloat(expectedResult[0].fees_expected) || 0
                    },
                    penalty: {
                        collected: parseFloat(collectedBreakdown[0].penalty_collected) || 0,
                        expected: parseFloat(expectedResult[0].penalty_expected) || 0
                    }
                },
                trend: {
                    change_from_last_month: parseFloat(changeFromLastMonth),
                    change_from_target: parseFloat(changeFromTarget),
                    formatted_change: `${changeFromTarget > 0 ? '+' : ''}${changeFromTarget}% from target`,
                    direction: parseFloat(changeFromLastMonth) >= 0 ? 'improving' : 'declining'
                },
                target: {
                    rate: targetRate,
                    status: performanceStatus,
                    variance: parseFloat(changeFromTarget),
                    formatted_variance: `${changeFromTarget > 0 ? '+' : ''}${changeFromTarget}%`
                },
                summary: {
                    total_loans_collected: collectedBreakdown[0].loans_collected,
                    total_payment_count: collectedBreakdown[0].payment_count,
                    total_installments_due: expectedResult[0].total_installments,
                    average_payment_amount: collectedBreakdown[0].payment_count > 0 
                        ? (currentCollected / collectedBreakdown[0].payment_count).toFixed(2) 
                        : 0
                },
                daily_trend: dailyTrend,
                officer_performance: officerPerformance
            }
        });

    } catch (err) {
        console.error('Error calculating Collections Rate:', err);
        return res.status(500).json({
            success: false,
            error: "Failed to calculate Collections Rate",
            message: err.message
        });
    }
});

/**
 * GET /active-loans
 * Get Active Loans count and details for a branch/office
 * 
 * Query Parameters:
 * - office_id (required): Branch office ID
 * - include_details (optional): Include detailed loan list (default: false)
 * - loan_officer_id (optional): Filter by specific loan officer
 * 
 * Formula: Active Loans Count = COUNT(loans WHERE status = 'disbursed' AND office_id = :branch_id)
 */
app.get('/active-loans', async (req, res) => {
    try {
        const { office_id, include_details, loan_officer_id } = req.query;

        // Validation
        if (!office_id) {
            return res.status(400).json({
                success: false,
                error: "office_id is required"
            });
        }

        // Get current active loans count
        const [activeLoansResult] = await pool.query(`
            SELECT COUNT(*) AS active_loans_count
            FROM loans
            WHERE office_id = ?
              AND status = 'disbursed'
              ${loan_officer_id ? 'AND loan_officer_id = ?' : ''}
        `, loan_officer_id ? [office_id, loan_officer_id] : [office_id]);

        // Get active loans count from last week for comparison
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
        const oneWeekAgoStr = oneWeekAgo.toISOString().split('T')[0];

        // Calculate weekly change (new disbursements - closed/written_off in the week)
        const [weeklyChangeResult] = await pool.query(`
            SELECT 
                COUNT(CASE WHEN disbursement_date >= ? AND status = 'disbursed' THEN 1 END) AS new_disbursements,
                COUNT(CASE WHEN (closed_date >= ? AND status IN ('closed', 'paid')) 
                           OR (written_off_date >= ? AND status = 'written_off') THEN 1 END) AS closed_loans
            FROM loans
            WHERE office_id = ?
              ${loan_officer_id ? 'AND loan_officer_id = ?' : ''}
        `, loan_officer_id ? [oneWeekAgoStr, oneWeekAgoStr, oneWeekAgoStr, office_id, loan_officer_id] : 
            [oneWeekAgoStr, oneWeekAgoStr, oneWeekAgoStr, office_id]);

        const weeklyChange = (weeklyChangeResult[0].new_disbursements || 0) - (weeklyChangeResult[0].closed_loans || 0);

        // Get total outstanding balance for active loans
        const [outstandingResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(l.principal_derived), 0) AS total_principal,
                COALESCE(SUM(l.interest_derived), 0) AS total_interest,
                COALESCE(SUM(l.fees_derived), 0) AS total_fees,
                COALESCE(SUM(l.penalty_derived), 0) AS total_penalty,
                COALESCE(SUM(
                    COALESCE(l.principal_derived, 0) + 
                    COALESCE(l.interest_derived, 0) + 
                    COALESCE(l.fees_derived, 0) + 
                    COALESCE(l.penalty_derived, 0)
                ), 0) AS total_outstanding
            FROM loans l
            WHERE l.office_id = ?
              AND l.status = 'disbursed'
              ${loan_officer_id ? 'AND l.loan_officer_id = ?' : ''}
        `, loan_officer_id ? [office_id, loan_officer_id] : [office_id]);

        // Get outstanding balance from repayment schedules (more accurate)
        const [scheduleOutstandingResult] = await pool.query(`
            SELECT
                COALESCE(SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived), 0) AS total_due,
                COALESCE(SUM(l.principal_derived), 0) AS principal_due,
                COALESCE(SUM(l.interest_derived), 0) AS interest_due,
                COALESCE(SUM(l.fees_derived), 0) AS fees_due,
                COALESCE(SUM(l.penalty_derived), 0) AS penalty_due,
                0 AS principal_paid,
                0 AS interest_paid,
                0 AS fees_paid,
                0 AS penalty_paid,
                COALESCE(SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived), 0) AS outstanding_balance
            FROM loans l
            WHERE l.office_id = ?
              AND l.status = 'disbursed'
              ${loan_officer_id ? 'AND l.loan_officer_id = ?' : ''}
        `, loan_officer_id ? [office_id, loan_officer_id] : [office_id]);

        // Get loan status breakdown
        const [statusBreakdownResult] = await pool.query(`
            SELECT 
                status,
                COUNT(*) AS count,
                SUM(principal) AS total_principal
            FROM loans
            WHERE office_id = ?
              ${loan_officer_id ? 'AND loan_officer_id = ?' : ''}
            GROUP BY status
        `, loan_officer_id ? [office_id, loan_officer_id] : [office_id]);

        // Get loans by loan product
        const [productBreakdownResult] = await pool.query(`
            SELECT 
                lp.id AS product_id,
                lp.name AS product_name,
                COUNT(l.id) AS loan_count,
                SUM(l.principal) AS total_principal
            FROM loans l
            LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
            WHERE l.office_id = ?
              AND l.status = 'disbursed'
              ${loan_officer_id ? 'AND l.loan_officer_id = ?' : ''}
            GROUP BY lp.id, lp.name
            ORDER BY loan_count DESC
        `, loan_officer_id ? [office_id, loan_officer_id] : [office_id]);

        // Get loans by loan officer
        const [officerBreakdownResult] = await pool.query(`
            SELECT 
                u.id AS officer_id,
                CONCAT(u.first_name, ' ', u.last_name) AS officer_name,
                COUNT(l.id) AS loan_count,
                SUM(l.principal) AS total_principal,
                AVG(l.principal) AS avg_loan_size
            FROM loans l
            JOIN users u ON l.loan_officer_id = u.id
            WHERE l.office_id = ?
              AND l.status = 'disbursed'
            GROUP BY u.id, u.first_name, u.last_name
            ORDER BY loan_count DESC
        `, [office_id]);

        // Get branch capacity info
        const [branchInfoResult] = await pool.query(`
            SELECT 
                id, name, branch_capacity
            FROM offices
            WHERE id = ?
        `, [office_id]);

        const branchCapacity = branchInfoResult[0]?.branch_capacity || 0;
        const activeLoansCount = activeLoansResult[0].active_loans_count || 0;
        const capacityUtilization = branchCapacity > 0 ? ((activeLoansCount / branchCapacity) * 100).toFixed(1) : null;

        // Build response object
        let responseData = {
            metric: "Active Loans",
            office_id: parseInt(office_id),
            office_name: branchInfoResult[0]?.name || null,
            current_period: {
                active_loans_count: activeLoansCount,
                formatted_count: activeLoansCount.toLocaleString(),
                weekly_change: weeklyChange,
                formatted_weekly_change: `${weeklyChange >= 0 ? '+' : ''}${weeklyChange} this week`,
                trend_direction: weeklyChange >= 0 ? 'growth' : 'decline'
            },
            outstanding_balance: {
                total_outstanding: parseFloat(scheduleOutstandingResult[0].outstanding_balance) || 0,
                principal_outstanding: parseFloat(scheduleOutstandingResult[0].principal_due) - parseFloat(scheduleOutstandingResult[0].principal_paid) || 0,
                interest_outstanding: parseFloat(scheduleOutstandingResult[0].interest_due) - parseFloat(scheduleOutstandingResult[0].interest_paid) || 0,
                fees_outstanding: parseFloat(scheduleOutstandingResult[0].fees_due) - parseFloat(scheduleOutstandingResult[0].fees_paid) || 0,
                penalty_outstanding: parseFloat(scheduleOutstandingResult[0].penalty_due) - parseFloat(scheduleOutstandingResult[0].penalty_paid) || 0,
                formatted_outstanding: formatCurrency(parseFloat(scheduleOutstandingResult[0].outstanding_balance) || 0)
            },
            capacity: {
                branch_capacity: branchCapacity,
                utilization_percentage: capacityUtilization ? parseFloat(capacityUtilization) : null,
                remaining_capacity: branchCapacity > 0 ? Math.max(0, branchCapacity - activeLoansCount) : null,
                status: capacityUtilization ? (parseFloat(capacityUtilization) >= 90 ? 'at_capacity' : 
                        parseFloat(capacityUtilization) >= 75 ? 'near_capacity' : 'available') : 'unknown'
            },
            status_breakdown: statusBreakdownResult.map(row => ({
                status: row.status,
                count: row.count,
                total_principal: parseFloat(row.total_principal) || 0
            })),
            product_breakdown: productBreakdownResult.map(row => ({
                product_id: row.product_id,
                product_name: row.product_name || 'Unknown',
                loan_count: row.loan_count,
                total_principal: parseFloat(row.total_principal) || 0
            })),
            officer_breakdown: officerBreakdownResult.map(row => ({
                officer_id: row.officer_id,
                officer_name: row.officer_name,
                loan_count: row.loan_count,
                total_principal: parseFloat(row.total_principal) || 0,
                avg_loan_size: parseFloat(row.avg_loan_size) || 0
            }))
        };

        // Include detailed loan list if requested
        if (include_details === 'true') {
            const [loanDetails] = await pool.query(`
                SELECT
                    l.id AS loan_id,
                    l.account_number,
                    l.principal,
                    l.interest_rate,
                    l.disbursement_date,
                    l.expected_maturity_date,
                    l.loan_term,
                    l.loan_term_type,
                    DATEDIFF(CURDATE(), l.disbursement_date) AS days_since_disbursement,
                    c.id AS client_id,
                    CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                    c.mobile AS client_mobile,
                    u.id AS officer_id,
                    CONCAT(u.first_name, ' ', u.last_name) AS officer_name,
                    lp.name AS product_name,
                    (l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived) AS outstanding_balance,
                    MAX(0, DATEDIFF(CURDATE(), l.expected_first_repayment_date)) AS days_in_arrears
                FROM loans l
                LEFT JOIN clients c ON l.client_id = c.id
                LEFT JOIN users u ON l.loan_officer_id = u.id
                LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
                WHERE l.office_id = ?
                  AND l.status = 'disbursed'
                  ${loan_officer_id ? 'AND l.loan_officer_id = ?' : ''}
                ORDER BY l.disbursement_date DESC
            `, loan_officer_id ? [office_id, loan_officer_id] : [office_id]);

            responseData.loan_details = loanDetails.map(loan => ({
                ...loan,
                principal: parseFloat(loan.principal) || 0,
                interest_rate: parseFloat(loan.interest_rate) || 0,
                outstanding_balance: parseFloat(loan.outstanding_balance) || 0,
                days_in_arrears: loan.days_in_arrears || 0,
                arrears_status: loan.days_in_arrears > 30 ? 'in_arrears' : 
                               loan.days_in_arrears > 0 ? 'overdue' : 'current'
            }));
        }

        // Response
        return res.json({
            success: true,
            data: responseData
        });

    } catch (err) {
        console.error('Error fetching Active Loans:', err);
        return res.status(500).json({
            success: false,
            error: "Failed to fetch Active Loans",
            message: err.message
        });
    }
});



/**
 * GET /province-branches-performance
 * Get Branch Performance Overview for Provincial Managers
 * 
 * Query Parameters:
 * - province_id (required): Province ID to filter branches
 * - period_start (optional): Start date for the period (YYYY-MM-DD)
 * - period_end (optional): End date for the period (YYYY-MM-DD)
 * - include_details (optional): Include detailed breakdown (default: false)
 * 
 * Returns: List of branches with net contribution and performance metrics
 */
app.get('/province-branches-performance', async (req, res) => {
    try {
        const { province_id, period_start, period_end, include_details } = req.query;

        // Validation
        if (!province_id) {
            return res.status(400).json({
                success: false,
                error: "province_id is required"
            });
        }

        // Set default period to current month if not provided
        const today = new Date();
        const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const currentMonthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        
        const startDate = period_start || currentMonthStart.toISOString().split('T')[0];
        const endDate = period_end || currentMonthEnd.toISOString().split('T')[0];

        // Get province info
        const [provinceInfo] = await pool.query(`
            SELECT id, name FROM province WHERE id = ?
        `, [province_id]);

        if (provinceInfo.length === 0) {
            return res.status(404).json({
                success: false,
                error: "Province not found"
            });
        }

        // Get all branches in the province
        const [branches] = await pool.query(`
            SELECT 
                o.id AS branch_id,
                o.name AS branch_name,
                o.branch_capacity,
                o.manager_id,
                CONCAT(u.first_name, ' ', u.last_name) AS manager_name,
                o.active,
                (SELECT COUNT(*) FROM users WHERE office_id = o.id AND status = 'active') AS staff_count
            FROM offices o
            LEFT JOIN users u ON o.manager_id = u.id
            WHERE o.province_id = ?
            ORDER BY o.name
        `, [province_id]);

        // Calculate performance metrics for each branch
        const branchPerformance = await Promise.all(branches.map(async (branch) => {
            const branchId = branch.branch_id;

            // Net Contribution = Total Income - Total Expenses
            // Income: Interest collected + Fees collected + Penalties collected
            // From loan_transactions where transaction_type = 'repayment'
            const [incomeResult] = await pool.query(`
                SELECT 
                    COALESCE(SUM(lt.interest), 0) AS interest_income,
                    COALESCE(SUM(lt.fee), 0) AS fee_income,
                    COALESCE(SUM(lt.penalty), 0) AS penalty_income,
                    COALESCE(SUM(lt.interest + lt.fee + lt.penalty), 0) AS total_income,
                    COALESCE(SUM(lt.principal), 0) AS principal_collected,
                    COUNT(DISTINCT lt.id) AS transaction_count
                FROM loan_transactions lt
                JOIN loans l ON lt.loan_id = l.id
                WHERE l.office_id = ?
                  AND lt.transaction_type = 'repayment'
                  AND lt.date BETWEEN ? AND ?
                  AND lt.status = 'approved'
            `, [branchId, startDate, endDate]);

            // Get expenses for the branch
            const [expenseResult] = await pool.query(`
                SELECT 
                    COALESCE(SUM(amount), 0) AS total_expenses,
                    COUNT(*) AS expense_count
                FROM expenses
                WHERE office_id = ?
                  AND date BETWEEN ? AND ?
                  AND status = 'approved'
            `, [branchId, startDate, endDate]);

            // Get other income
            const [otherIncomeResult] = await pool.query(`
                SELECT 
                    COALESCE(SUM(amount), 0) AS other_income
                FROM other_income
                WHERE office_id = ?
                  AND date BETWEEN ? AND ?
                  AND status = 'approved'
            `, [branchId, startDate, endDate]);

            // Get ledger income
            const [ledgerIncomeResult] = await pool.query(`
                SELECT 
                    COALESCE(SUM(amount), 0) AS ledger_income
                FROM ledger_income
                WHERE office_id = ?
                  AND date BETWEEN ? AND ?
            `, [branchId, startDate, endDate]);

            // Calculate net contribution
            const interestIncome = parseFloat(incomeResult[0].interest_income) || 0;
            const feeIncome = parseFloat(incomeResult[0].fee_income) || 0;
            const penaltyIncome = parseFloat(incomeResult[0].penalty_income) || 0;
            const totalLoanIncome = parseFloat(incomeResult[0].total_income) || 0;
            const otherIncome = parseFloat(otherIncomeResult[0].other_income) || 0;
            const ledgerIncome = parseFloat(ledgerIncomeResult[0].ledger_income) || 0;
            const totalExpenses = parseFloat(expenseResult[0].total_expenses) || 0;
            
            const totalIncome = totalLoanIncome + otherIncome + ledgerIncome;
            const netContribution = totalIncome - totalExpenses;

            // Get active loans count
            const [activeLoansResult] = await pool.query(`
                SELECT COUNT(*) AS active_loans
                FROM loans
                WHERE office_id = ?
                  AND status = 'disbursed'
            `, [branchId]);

            // Get active clients count
            const [activeClientsResult] = await pool.query(`
                SELECT COUNT(*) AS active_clients
                FROM clients
                WHERE office_id = ?
                  AND status = 'active'
            `, [branchId]);

            // Get portfolio value (outstanding balance)
            const [portfolioResult] = await pool.query(`
                SELECT 
                    COALESCE(SUM(l.principal_derived), 0) AS total_principal,
                    COALESCE(SUM(l.interest_derived), 0) AS total_interest,
                    COALESCE(SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived), 0) AS total_portfolio
                FROM loans l
                WHERE l.office_id = ?
                  AND l.status = 'disbursed'
            `, [branchId]);

            // Get disbursements for the period
            const [disbursementsResult] = await pool.query(`
                SELECT 
                    COUNT(*) AS disbursement_count,
                    COALESCE(SUM(principal), 0) AS total_disbursed
                FROM loans
                WHERE office_id = ?
                  AND status = 'disbursed'
                  AND disbursement_date BETWEEN ? AND ?
            `, [branchId, startDate, endDate]);

            // Get PAR (Portfolio at Risk) - using SUM aggregation to comply with GROUP BY
            const [parResult] = await pool.query(`
                SELECT
                    COALESCE(SUM(CASE WHEN DATEDIFF(CURDATE(), l.expected_first_repayment_date) > 30 THEN (l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived) ELSE 0 END), 0) AS par_balance,
                    COALESCE(SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived), 0) AS total_portfolio,
                    CASE
                        WHEN SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived) > 0
                        THEN ROUND((SUM(CASE WHEN DATEDIFF(CURDATE(), l.expected_first_repayment_date) > 30 THEN (l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived) ELSE 0 END) / SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived)) * 100, 2)
                        ELSE 0
                    END AS par_rate
                FROM loans l
                WHERE l.office_id = ?
                  AND l.status = 'disbursed'
            `, [branchId]);

            // Get collections - use separate queries to avoid GROUP BY issues
            const [collectedResult] = await pool.query(`
                SELECT 
                    COALESCE(SUM(lt.principal + lt.interest + lt.fee + lt.penalty), 0) AS total_collected
                FROM loan_transactions lt
                JOIN loans l ON lt.loan_id = l.id
                WHERE l.office_id = ?
                  AND lt.transaction_type = 'repayment'
                  AND lt.date BETWEEN ? AND ?
                  AND lt.reversed = 0
                  AND lt.status = 'approved'
                  AND l.status IN ('disbursed', 'closed', 'paid')
            `, [branchId, startDate, endDate]);

            const [expectedResult] = await pool.query(`
                SELECT
                    COALESCE(SUM(l.principal_derived + l.interest_derived + l.fees_derived + l.penalty_derived), 0) AS total_expected
                FROM loans l
                WHERE l.office_id = ?
                  AND l.disbursement_date BETWEEN ? AND ?
                  AND l.status = 'disbursed'
            `, [branchId, startDate, endDate]);

            const totalCollected = parseFloat(collectedResult[0].total_collected) || 0;
            const totalExpected = parseFloat(expectedResult[0].total_expected) || 0;
            const collectionRate = totalExpected > 0 ? ((totalCollected / totalExpected) * 100).toFixed(2) : 0;

            return {
                branch_id: branchId,
                branch_name: branch.branch_name,
                manager_name: branch.manager_name,
                staff_count: branch.staff_count,
                branch_capacity: branch.branch_capacity,
                is_active: branch.active === 1,
                net_contribution: {
                    total: netContribution,
                    formatted: formatCurrency(netContribution),
                    income: {
                        interest: interestIncome,
                        fees: feeIncome,
                        penalties: penaltyIncome,
                        loan_income: totalLoanIncome,
                        other_income: otherIncome,
                        ledger_income: ledgerIncome,
                        total: totalIncome
                    },
                    expenses: totalExpenses
                },
                portfolio: {
                    active_loans: activeLoansResult[0].active_loans,
                    active_clients: activeClientsResult[0].active_clients,
                    total_portfolio: parseFloat(portfolioResult[0].total_portfolio) || 0,
                    formatted_portfolio: formatCurrency(parseFloat(portfolioResult[0].total_portfolio) || 0)
                },
                disbursements: {
                    count: disbursementsResult[0].disbursement_count,
                    total: parseFloat(disbursementsResult[0].total_disbursed) || 0,
                    formatted: formatCurrency(parseFloat(disbursementsResult[0].total_disbursed) || 0)
                },
                par: {
                    rate: parseFloat(parResult[0].par_rate) || 0,
                    par_balance: parseFloat(parResult[0].par_balance) || 0
                },
                collections: {
                    rate: parseFloat(collectionRate) || 0,
                    collected: totalCollected,
                    expected: totalExpected
                }
            };
        }));

        // Sort branches by net contribution (highest first)
        branchPerformance.sort((a, b) => b.net_contribution.total - a.net_contribution.total);

        // Calculate province totals
        const provinceTotals = {
            total_branches: branches.length,
            active_branches: branches.filter(b => b.active === 1).length,
            total_staff: branches.reduce((sum, b) => sum + b.staff_count, 0),
            total_net_contribution: branchPerformance.reduce((sum, b) => sum + b.net_contribution.total, 0),
            total_portfolio: branchPerformance.reduce((sum, b) => sum + b.portfolio.total_portfolio, 0),
            total_active_loans: branchPerformance.reduce((sum, b) => sum + b.portfolio.active_loans, 0),
            total_active_clients: branchPerformance.reduce((sum, b) => sum + b.portfolio.active_clients, 0),
            average_par_rate: branchPerformance.reduce((sum, b) => sum + b.par.rate, 0) / (branches.length || 1),
            average_collection_rate: branchPerformance.reduce((sum, b) => sum + b.collections.rate, 0) / (branches.length || 1)
        };

        // Build response
        const responseData = {
            metric: "Branch Performance Overview",
            province: {
                id: parseInt(province_id),
                name: provinceInfo[0].name
            },
            period: {
                start_date: startDate,
                end_date: endDate
            },
            province_summary: {
                total_branches: provinceTotals.total_branches,
                active_branches: provinceTotals.active_branches,
                total_staff: provinceTotals.total_staff,
                total_net_contribution: provinceTotals.total_net_contribution,
                formatted_net_contribution: formatCurrency(provinceTotals.total_net_contribution),
                total_portfolio: provinceTotals.total_portfolio,
                formatted_portfolio: formatCurrency(provinceTotals.total_portfolio),
                total_active_loans: provinceTotals.total_active_loans,
                total_active_clients: provinceTotals.total_active_clients,
                average_par_rate: parseFloat(provinceTotals.average_par_rate.toFixed(2)),
                average_collection_rate: parseFloat(provinceTotals.average_collection_rate.toFixed(2))
            },
            branches: branchPerformance.map((branch, index) => ({
                rank: index + 1,
                branch_id: branch.branch_id,
                branch_name: branch.branch_name,
                manager_name: branch.manager_name,
                net_contribution: branch.net_contribution.formatted,
                net_contribution_value: branch.net_contribution.total,
                portfolio: branch.portfolio,
                disbursements: branch.disbursements,
                par: branch.par,
                collections: branch.collections,
                staff_count: branch.staff_count
            }))
        };

        // Include detailed breakdown if requested
        if (include_details === 'true') {
            responseData.detailed_breakdown = branchPerformance;
        }

        // Response
        return res.json({
            success: true,
            data: responseData
        });

    } catch (err) {
        console.error('Error fetching Province Branches Performance:', err);
        return res.status(500).json({
            success: false,
            error: "Failed to fetch Province Branches Performance",
            message: err.message
        });
    }
});

/**
 * GET /monthly-disbursement
 * Calculate Monthly Disbursement for a branch/office
 * 
 * Query Parameters:
 * - user_id (required): User ID (branch manager)
 * - office_id (required): Branch office ID
 * - period_start (optional): Start date for the period (YYYY-MM-DD)
 * - period_end (optional): End date for the period (YYYY-MM-DD)
 * - target (optional): Target amount (default: 450000)
 * 
 * Formula: Monthly Disbursement = SUM(loans.approved_amount)
 * WHERE loans.office_id = {branch_id}
 *   AND loans.status = 'disbursed'
 *   AND loans.disbursement_date BETWEEN {month_start} AND {month_end}
 * 
 * Status Indicators:
 * - ✓ On Track: ≥ Target (K450,000+)
 * - ⚠ At Risk: 70-99% of Target
 * - ✗ Below Target: < 70% of Target
 */
app.get('/monthly-disbursement', async (req, res) => {
    try {
        const { user_id, office_id, period_start, period_end, target } = req.query;

        // Validation
        if (!user_id && !office_id) {
            return res.status(400).json({
                success: false,
                error: "user_id or office_id is required"
            });
        }

        // Determine the office_id to use
        let targetOfficeId = office_id;
        
        // If only user_id is provided, get the user's office_id
        if (!office_id && user_id) {
            const [userResult] = await pool.query(`
                SELECT office_id FROM users WHERE id = ? AND status = 'active'
            `, [user_id]);
            
            if (userResult.length === 0) {
                return res.status(404).json({
                    success: false,
                    error: "User not found"
                });
            }
            
            targetOfficeId = userResult[0].office_id;
        }

        // Set default period to current month if not provided
        const today = new Date();
        const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const currentMonthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        
        const startDate = period_start || currentMonthStart.toISOString().split('T')[0];
        const endDate = period_end || currentMonthEnd.toISOString().split('T')[0];
        const targetAmount = parseFloat(target) || 450000;

        // Calculate previous month for trend comparison
        const prevMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
        const prevStartDate = prevMonthStart.toISOString().split('T')[0];
        const prevEndDate = prevMonthEnd.toISOString().split('T')[0];

        // Main query for current period disbursement
        const [currentPeriodResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(approved_amount), 0) AS monthly_disbursement,
                COUNT(*) AS disbursement_count,
                AVG(approved_amount) AS avg_loan_size,
                MIN(approved_amount) AS min_loan,
                MAX(approved_amount) AS max_loan
            FROM loans
            WHERE office_id = ?
              AND status = 'disbursed'
              AND disbursement_date BETWEEN ? AND ?
        `, [targetOfficeId, startDate, endDate]);

        // Query for previous period (for trend comparison)
        const [prevPeriodResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(approved_amount), 0) AS monthly_disbursement,
                COUNT(*) AS disbursement_count
            FROM loans
            WHERE office_id = ?
              AND status = 'disbursed'
              AND disbursement_date BETWEEN ? AND ?
        `, [targetOfficeId, prevStartDate, prevEndDate]);

        // Get disbursements by loan product
        const [productBreakdownResult] = await pool.query(`
            SELECT 
                lp.id AS product_id,
                lp.name AS product_name,
                COUNT(l.id) AS loan_count,
                SUM(l.approved_amount) AS total_disbursed,
                AVG(l.approved_amount) AS avg_loan_size
            FROM loans l
            LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
            WHERE l.office_id = ?
              AND l.status = 'disbursed'
              AND l.disbursement_date BETWEEN ? AND ?
            GROUP BY lp.id, lp.name
            ORDER BY total_disbursed DESC
        `, [targetOfficeId, startDate, endDate]);

        // Get disbursements by loan officer
        const [officerBreakdownResult] = await pool.query(`
            SELECT 
                u.id AS officer_id,
                CONCAT(u.first_name, ' ', u.last_name) AS officer_name,
                COUNT(l.id) AS loan_count,
                SUM(l.approved_amount) AS total_disbursed,
                AVG(l.approved_amount) AS avg_loan_size
            FROM loans l
            JOIN users u ON l.loan_officer_id = u.id
            WHERE l.office_id = ?
              AND l.status = 'disbursed'
              AND l.disbursement_date BETWEEN ? AND ?
            GROUP BY u.id, u.first_name, u.last_name
            ORDER BY total_disbursed DESC
        `, [targetOfficeId, startDate, endDate]);

        // Get daily disbursement trend
        const [dailyTrendResult] = await pool.query(`
            SELECT 
                disbursement_date AS date,
                COUNT(*) AS loan_count,
                SUM(approved_amount) AS daily_total
            FROM loans
            WHERE office_id = ?
              AND status = 'disbursed'
              AND disbursement_date BETWEEN ? AND ?
            GROUP BY disbursement_date
            ORDER BY disbursement_date DESC
        `, [targetOfficeId, startDate, endDate]);

        // Calculate values
        const currentDisbursement = parseFloat(currentPeriodResult[0].monthly_disbursement) || 0;
        const prevDisbursement = parseFloat(prevPeriodResult[0].monthly_disbursement) || 0;
        const achievementPercentage = targetAmount > 0 ? (currentDisbursement / targetAmount) * 100 : 0;
        const changeFromLastMonth = prevDisbursement > 0 ? ((currentDisbursement - prevDisbursement) / prevDisbursement) * 100 : 0;

        // Determine status
        let status = 'on_track';
        let statusIcon = '✓';
        let statusLabel = 'On Track';
        
        if (achievementPercentage >= 100) {
            status = 'on_track';
            statusIcon = '✓';
            statusLabel = 'On Track';
        } else if (achievementPercentage >= 70) {
            status = 'at_risk';
            statusIcon = '⚠';
            statusLabel = 'At Risk';
        } else {
            status = 'below_target';
            statusIcon = '✗';
            statusLabel = 'Below Target';
        }

        // Get branch info
        const [branchInfoResult] = await pool.query(`
            SELECT id, name FROM offices WHERE id = ?
        `, [targetOfficeId]);

        // Calculate remaining days and required daily rate
        const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
        const daysRemaining = daysInMonth - today.getDate();
        const remainingTarget = Math.max(0, targetAmount - currentDisbursement);
        const requiredDailyRate = daysRemaining > 0 ? remainingTarget / daysRemaining : 0;

        // Build response
        const responseData = {
            metric: "Monthly Disbursement",
            user_id: user_id ? parseInt(user_id) : null,
            office_id: parseInt(targetOfficeId),
            office_name: branchInfoResult[0]?.name || null,
            period: {
                start_date: startDate,
                end_date: endDate
            },
            current_period: {
                total_disbursement: currentDisbursement,
                formatted: formatCurrency(currentDisbursement),
                disbursement_count: currentPeriodResult[0].disbursement_count || 0,
                avg_loan_size: parseFloat(currentPeriodResult[0].avg_loan_size) || 0,
                min_loan: parseFloat(currentPeriodResult[0].min_loan) || 0,
                max_loan: parseFloat(currentPeriodResult[0].max_loan) || 0
            },
            previous_period: {
                start_date: prevStartDate,
                end_date: prevEndDate,
                total_disbursement: prevDisbursement,
                formatted: formatCurrency(prevDisbursement),
                disbursement_count: prevPeriodResult[0].disbursement_count || 0
            },
            target: {
                amount: targetAmount,
                formatted: formatCurrency(targetAmount),
                achievement_percentage: parseFloat(achievementPercentage.toFixed(2)),
                remaining: remainingTarget,
                remaining_formatted: formatCurrency(remainingTarget)
            },
            status: {
                code: status,
                icon: statusIcon,
                label: statusLabel,
                achievement_percentage: parseFloat(achievementPercentage.toFixed(2)),
                formatted_percentage: `${achievementPercentage.toFixed(1)}%`
            },
            trend: {
                change_from_last_month: parseFloat(changeFromLastMonth.toFixed(2)),
                direction: changeFromLastMonth >= 0 ? 'increase' : 'decrease',
                formatted_change: `${changeFromLastMonth >= 0 ? '+' : ''}${changeFromLastMonth.toFixed(1)}% from last month`
            },
            projection: {
                days_remaining: daysRemaining,
                required_daily_rate: parseFloat(requiredDailyRate.toFixed(2)),
                required_daily_formatted: formatCurrency(requiredDailyRate),
                on_track_to_meet_target: currentDisbursement >= targetAmount || (daysRemaining > 0 && requiredDailyRate <= currentDisbursement / today.getDate())
            },
            breakdown: {
                by_product: productBreakdownResult.map(row => ({
                    product_id: row.product_id,
                    product_name: row.product_name || 'Unknown',
                    loan_count: row.loan_count,
                    total_disbursed: parseFloat(row.total_disbursed) || 0,
                    formatted: formatCurrency(parseFloat(row.total_disbursed) || 0),
                    avg_loan_size: parseFloat(row.avg_loan_size) || 0
                })),
                by_officer: officerBreakdownResult.map(row => ({
                    officer_id: row.officer_id,
                    officer_name: row.officer_name,
                    loan_count: row.loan_count,
                    total_disbursed: parseFloat(row.total_disbursed) || 0,
                    formatted: formatCurrency(parseFloat(row.total_disbursed) || 0),
                    avg_loan_size: parseFloat(row.avg_loan_size) || 0
                }))
            },
            daily_trend: dailyTrendResult.map(row => ({
                date: row.date,
                loan_count: row.loan_count,
                daily_total: parseFloat(row.daily_total) || 0,
                formatted: formatCurrency(parseFloat(row.daily_total) || 0)
            }))
        };

        // Response
        return res.json({
            success: true,
            data: responseData
        });

    } catch (err) {
        console.error('Error calculating Monthly Disbursement:', err);
        return res.status(500).json({
            success: false,
            error: "Failed to calculate Monthly Disbursement",
            message: err.message
        });
    }
});

/**
 * POST /api/reviews/signoff
 * Create a performance review sign-off record
 */
app.post('/api/reviews/signoff', async (req, res) => {
    try {
        const { 
            position, 
            signature, 
            signedAt, 
            reviewType, 
            user_id, 
            office_id, 
            notes 
        } = req.body;

        // Validation
        if (!position) {
            return res.status(400).json({
                success: false,
                error: 'position is required'
            });
        }

        if (!signature) {
            return res.status(400).json({
                success: false,
                error: 'signature is required'
            });
        }

        if (!signedAt) {
            return res.status(400).json({
                success: false,
                error: 'signedAt is required'
            });
        }

        if (!reviewType) {
            return res.status(400).json({
                success: false,
                error: 'reviewType is required'
            });
        }

        // Validate signedAt is a valid date
        const signedAtDate = new Date(signedAt);
        if (isNaN(signedAtDate.getTime())) {
            return res.status(400).json({
                success: false,
                error: 'signedAt must be a valid ISO timestamp'
            });
        }

        // Insert the sign-off record
        const [result] = await pool.query(`
            INSERT INTO review_signoffs 
            (position, signature, signed_at, review_type, user_id, office_id, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `, [position, signature, signedAtDate, reviewType, user_id || null, office_id || null, notes || null]);

        // Fetch the inserted record
        const [newSignoff] = await pool.query(`
            SELECT * FROM review_signoffs WHERE id = ?
        `, [result.insertId]);

        res.status(201).json({
            success: true,
            message: 'Review sign-off recorded successfully',
            data: newSignoff[0]
        });

    } catch (error) {
        console.error('Error creating review sign-off:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create review sign-off'
        });
    }
});

/**
 * GET /api/reviews/signoffs
 * Get all review sign-offs with optional filtering
 */
app.get('/api/reviews/signoffs', async (req, res) => {
    try {
        const { 
            user_id, 
            office_id, 
            position, 
            reviewType, 
            start_date, 
            end_date,
            limit = 50
        } = req.query;

        let sql = 'SELECT * FROM review_signoffs WHERE 1=1';
        const params = [];

        if (user_id) {
            sql += ' AND user_id = ?';
            params.push(parseInt(user_id));
        }

        if (office_id) {
            sql += ' AND office_id = ?';
            params.push(parseInt(office_id));
        }

        if (position) {
            sql += ' AND position = ?';
            params.push(position);
        }

        if (reviewType) {
            sql += ' AND review_type = ?';
            params.push(reviewType);
        }

        if (start_date) {
            sql += ' AND signed_at >= ?';
            params.push(start_date);
        }

        if (end_date) {
            sql += ' AND signed_at <= ?';
            params.push(end_date);
        }

        sql += ' ORDER BY created_at DESC LIMIT ?';
        params.push(parseInt(limit));

        const [signoffs] = await pool.query(sql, params);

        res.json({
            success: true,
            count: signoffs.length,
            data: signoffs
        });

    } catch (error) {
        console.error('Error fetching review sign-offs:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch review sign-offs'
        });
    }
});

/**
 * GET /api/reviews/signoffs/:id
 * Get a single review sign-off by ID
 */
app.get('/api/reviews/signoffs/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const [signoffs] = await pool.query(`
            SELECT * FROM review_signoffs WHERE id = ?
        `, [id]);

        if (signoffs.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Review sign-off not found'
            });
        }

        res.json({
            success: true,
            data: signoffs[0]
        });

    } catch (error) {
        console.error('Error fetching review sign-off:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch review sign-off'
        });
    }
});

/**
 * POST /api/reviews/schedule
 * Schedule a new performance review
 */
app.post('/api/reviews/schedule', async (req, res) => {
    try {
        const {
            position,
            reviewType,
            title,
            description,
            scheduledDate,
            scheduledTime,
            assignee,
            priority,
            sendReminder,
            reminderDaysBefore,
            user_id,
            office_id
        } = req.body;

        // Validate required fields
        if (!position || !reviewType || !title || !scheduledDate) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: position, reviewType, title, and scheduledDate are required.'
            });
        }

        // Validate title length
        if (title.trim().length < 3) {
            return res.status(400).json({
                success: false,
                error: 'Review title must be at least 3 characters long.'
            });
        }

        // Combine date and time
        const scheduledDateTime = new Date(`${scheduledDate}T${scheduledTime || '09:00'}`);
        const now = new Date();

        // Validate scheduled date is in the future
        if (scheduledDateTime <= now) {
            return res.status(400).json({
                success: false,
                error: 'Scheduled date and time must be in the future.'
            });
        }

        // Validate reminder days
        const reminderDays = reminderDaysBefore || 1;
        if (sendReminder && (reminderDays < 1 || reminderDays > 30)) {
            return res.status(400).json({
                success: false,
                error: 'Reminder days must be between 1 and 30.'
            });
        }

        // Insert the scheduled review
        const [result] = await pool.query(`
            INSERT INTO scheduled_reviews 
            (position, review_type, title, description, scheduled_date_time, assignee, 
             priority, send_reminder, reminder_days_before, status, created_by, user_id, office_id, 
             created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, NOW(), NOW())
        `, [
            position,
            reviewType,
            title.trim(),
            description?.trim() || null,
            scheduledDateTime,
            assignee || position,
            priority || 'medium',
            sendReminder !== false ? 1 : 0,
            reminderDays,
            user_id || null,
            user_id || null,
            office_id || null
        ]);

        // Fetch the inserted record
        const [newReview] = await pool.query(`
            SELECT * FROM scheduled_reviews WHERE id = ?
        `, [result.insertId]);

        res.status(201).json({
            success: true,
            message: 'Review scheduled successfully',
            data: {
                id: newReview[0].id,
                position: newReview[0].position,
                reviewType: newReview[0].review_type,
                title: newReview[0].title,
                description: newReview[0].description,
                scheduledDateTime: newReview[0].scheduled_date_time,
                assignee: newReview[0].assignee,
                priority: newReview[0].priority,
                status: newReview[0].status,
                sendReminder: newReview[0].send_reminder === 1,
                reminderDaysBefore: newReview[0].reminder_days_before,
                createdAt: newReview[0].created_at
            }
        });

    } catch (error) {
        console.error('Error scheduling review:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to schedule review'
        });
    }
});

/**
 * GET /api/reviews/schedule
 * Get all scheduled reviews with optional filtering
 */
app.get('/api/reviews/schedule', async (req, res) => {
    try {
        const {
            position,
            status,
            upcoming,
            user_id,
            office_id,
            start_date,
            end_date,
            limit = 50
        } = req.query;

        let sql = 'SELECT * FROM scheduled_reviews WHERE 1=1';
        const params = [];

        // Filter by position
        if (position) {
            sql += ' AND position = ?';
            params.push(position);
        }

        // Filter by status
        if (status) {
            sql += ' AND status = ?';
            params.push(status);
        }

        // Filter by user_id
        if (user_id) {
            sql += ' AND (user_id = ? OR created_by = ?)';
            params.push(parseInt(user_id), parseInt(user_id));
        }

        // Filter by office_id
        if (office_id) {
            sql += ' AND office_id = ?';
            params.push(parseInt(office_id));
        }

        // Filter by date range
        if (start_date) {
            sql += ' AND scheduled_date_time >= ?';
            params.push(start_date);
        }

        if (end_date) {
            sql += ' AND scheduled_date_time <= ?';
            params.push(end_date);
        }

        // Filter for upcoming reviews
        if (upcoming === 'true') {
            sql += ' AND scheduled_date_time > NOW() AND status = ?';
            params.push('scheduled');
        }

        sql += ' ORDER BY scheduled_date_time ASC LIMIT ?';
        params.push(parseInt(limit));

        const [reviews] = await pool.query(sql, params);

        res.json({
            success: true,
            count: reviews.length,
            data: reviews.map(review => ({
                id: review.id,
                position: review.position,
                reviewType: review.review_type,
                title: review.title,
                description: review.description,
                scheduledDateTime: review.scheduled_date_time,
                assignee: review.assignee,
                priority: review.priority,
                status: review.status,
                sendReminder: review.send_reminder === 1,
                reminderDaysBefore: review.reminder_days_before,
                createdBy: review.created_by,
                createdAt: review.created_at,
                updatedAt: review.updated_at
            }))
        });

    } catch (error) {
        console.error('Error fetching scheduled reviews:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch scheduled reviews'
        });
    }
});

/**
 * GET /api/reviews/schedule/:id
 * Get a single scheduled review by ID
 */
app.get('/api/reviews/schedule/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const [reviews] = await pool.query(`
            SELECT * FROM scheduled_reviews WHERE id = ?
        `, [id]);

        if (reviews.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Scheduled review not found'
            });
        }

        const review = reviews[0];

        res.json({
            success: true,
            data: {
                id: review.id,
                position: review.position,
                reviewType: review.review_type,
                title: review.title,
                description: review.description,
                scheduledDateTime: review.scheduled_date_time,
                assignee: review.assignee,
                priority: review.priority,
                status: review.status,
                sendReminder: review.send_reminder === 1,
                reminderDaysBefore: review.reminder_days_before,
                createdBy: review.created_by,
                user_id: review.user_id,
                office_id: review.office_id,
                createdAt: review.created_at,
                updatedAt: review.updated_at
            }
        });

    } catch (error) {
        console.error('Error fetching scheduled review:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch scheduled review'
        });
    }
});

/**
 * PUT /api/reviews/schedule/:id
 * Update a scheduled review
 */
app.put('/api/reviews/schedule/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const {
            position,
            reviewType,
            title,
            description,
            scheduledDate,
            scheduledTime,
            assignee,
            priority,
            sendReminder,
            reminderDaysBefore,
            status
        } = req.body;

        // Check if review exists
        const [existingReview] = await pool.query(`
            SELECT * FROM scheduled_reviews WHERE id = ?
        `, [id]);

        if (existingReview.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Scheduled review not found'
            });
        }

        // Build update query dynamically
        const updates = [];
        const params = [];

        if (position !== undefined) {
            updates.push('position = ?');
            params.push(position);
        }

        if (reviewType !== undefined) {
            updates.push('review_type = ?');
            params.push(reviewType);
        }

        if (title !== undefined) {
            if (title.trim().length < 3) {
                return res.status(400).json({
                    success: false,
                    error: 'Review title must be at least 3 characters long.'
                });
            }
            updates.push('title = ?');
            params.push(title.trim());
        }

        if (description !== undefined) {
            updates.push('description = ?');
            params.push(description?.trim() || null);
        }

        if (scheduledDate !== undefined || scheduledTime !== undefined) {
            const currentDate = existingReview[0].scheduled_date_time;
            const date = scheduledDate || currentDate.toISOString().split('T')[0];
            const time = scheduledTime || currentDate.toTimeString().slice(0, 5);
            const scheduledDateTime = new Date(`${date}T${time}`);
            
            updates.push('scheduled_date_time = ?');
            params.push(scheduledDateTime);
        }

        if (assignee !== undefined) {
            updates.push('assignee = ?');
            params.push(assignee);
        }

        if (priority !== undefined) {
            updates.push('priority = ?');
            params.push(priority);
        }

        if (sendReminder !== undefined) {
            updates.push('send_reminder = ?');
            params.push(sendReminder ? 1 : 0);
        }

        if (reminderDaysBefore !== undefined) {
            updates.push('reminder_days_before = ?');
            params.push(reminderDaysBefore);
        }

        if (status !== undefined) {
            const validStatuses = ['scheduled', 'in-progress', 'completed', 'cancelled'];
            if (!validStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
                });
            }
            updates.push('status = ?');
            params.push(status);
        }

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid update fields provided'
            });
        }

        updates.push('updated_at = NOW()');
        params.push(id);

        await pool.query(`
            UPDATE scheduled_reviews SET ${updates.join(', ')} WHERE id = ?
        `, params);

        // Fetch the updated record
        const [updatedReview] = await pool.query(`
            SELECT * FROM scheduled_reviews WHERE id = ?
        `, [id]);

        res.json({
            success: true,
            message: 'Review updated successfully',
            data: {
                id: updatedReview[0].id,
                title: updatedReview[0].title,
                status: updatedReview[0].status,
                scheduledDateTime: updatedReview[0].scheduled_date_time
            }
        });

    } catch (error) {
        console.error('Error updating scheduled review:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update scheduled review'
        });
    }
});

/**
 * DELETE /api/reviews/schedule/:id
 * Cancel/delete a scheduled review
 */
app.delete('/api/reviews/schedule/:id', async (req, res) => {
    try {
        const { id } = req.params;

        // Check if review exists
        const [existingReview] = await pool.query(`
            SELECT * FROM scheduled_reviews WHERE id = ?
        `, [id]);

        if (existingReview.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Scheduled review not found'
            });
        }

        // Delete the review
        await pool.query(`
            DELETE FROM scheduled_reviews WHERE id = ?
        `, [id]);

        res.json({
            success: true,
            message: 'Scheduled review cancelled successfully'
        });

    } catch (error) {
        console.error('Error deleting scheduled review:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to cancel scheduled review'
        });
    }
});

/**
 * PATCH /api/reviews/schedule/:id/status
 * Update only the status of a scheduled review
 */
app.patch('/api/reviews/schedule/:id/status', async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!status) {
            return res.status(400).json({
                success: false,
                error: 'status is required'
            });
        }

        const validStatuses = ['scheduled', 'in-progress', 'completed', 'cancelled'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
            });
        }

        // Check if review exists
        const [existingReview] = await pool.query(`
            SELECT * FROM scheduled_reviews WHERE id = ?
        `, [id]);

        if (existingReview.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Scheduled review not found'
            });
        }

        // Update status
        await pool.query(`
            UPDATE scheduled_reviews SET status = ?, updated_at = NOW() WHERE id = ?
        `, [status, id]);

        res.json({
            success: true,
            message: 'Review status updated successfully',
            data: {
                id: parseInt(id),
                previousStatus: existingReview[0].status,
                newStatus: status
            }
        });

    } catch (error) {
        console.error('Error updating review status:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update review status'
        });
    }
});

/**
 * GET /branch-collection-waterfall
 * Calculate Collections Waterfall for a branch/office
 * 
 * Query Parameters:
 * - office_id (required): Branch office ID
 * - start_date (optional): Start date for the period (YYYY-MM-DD) - default: 2023-02-01
 * - end_date (optional): End date for the period (YYYY-MM-DD) - default: current date
 * 
 * Collections Waterfall Metrics:
 * - Due: Total amount expected within a period (from loan_repayment_schedules.total_due)
 * - Collected: Full payments + reloan payments (payment_apply_to = 'full_payment' OR 'reloan_payment')
 * - Partial: Partial payments only (payment_apply_to = 'part_payment')
 * - Overdue: Uncollected amounts past due date
 * - Compliance: (Collected/Due) × 100
 * 
 * Database Enums Used:
 * - transaction_type: 'repayment' (from loan_transactions)
 * - payment_apply_to: 'full_payment', 'part_payment', 'reloan_payment' (from loan_transactions)
 * - loan status: 'disbursed', 'closed', 'paid' (from loans)
 */
app.get('/branch-collection-waterfall', async (req, res) => {
    try {
        const { office_id, start_date, end_date } = req.query;

        // Validation
        if (!office_id) {
            return res.status(400).json({
                success: false,
                error: "office_id is required"
            });
        }

        // Set default dates
        const today = new Date();
        const defaultStartDate = new Date(today.getFullYear(), today.getMonth() - 1, 24);
        const defaultEndDate = new Date(today.getFullYear(), today.getMonth(), 24);
        
        const startDate = start_date || defaultStartDate.toISOString().split('T')[0];
        const endDate = end_date || defaultEndDate.toISOString().split('T')[0];

        // Get branch info
        const [branchInfoResult] = await pool.query(`
            SELECT id, name FROM offices WHERE id = ?
        `, [office_id]);

        if (branchInfoResult.length === 0) {
            return res.status(404).json({
                success: false,
                error: "Branch/Office not found"
            });
        }

        // 1. DUE AMOUNT - Total amount expected to be collected within the period
        // Sum of total_due from repayment schedules within the period
        const [dueResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(lrs.total_due), 0) AS total_due,
                COALESCE(SUM(lrs.principal), 0) AS principal_due,
                COALESCE(SUM(lrs.interest), 0) AS interest_due,
                COALESCE(SUM(lrs.fees), 0) AS fees_due,
                COALESCE(SUM(lrs.penalty), 0) AS penalty_due,
                COUNT(DISTINCT lrs.loan_id) AS loans_with_due,
                COUNT(*) AS total_installments
            FROM loan_repayment_schedules lrs
            JOIN loans l ON lrs.loan_id = l.id
            WHERE l.office_id = ?
              AND lrs.due_date BETWEEN ? AND ?
              AND l.status = 'disbursed'
        `, [office_id, startDate, endDate]);

        // 2. COLLECTED AMOUNT - Full payments and reloan payments received
        // Sum of credits from repayment transactions (full_payment, reloan_payment, or NULL for legacy)
        // payment_apply_to enum: 'full_payment', 'part_payment', 'reloan_payment'
        // Note: part_payment is tracked separately as "Partial"
        const [collectedResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(lt.credit), 0) AS total_collected,
                COALESCE(SUM(lt.principal), 0) AS principal_collected,
                COALESCE(SUM(lt.interest), 0) AS interest_collected,
                COALESCE(SUM(lt.fee), 0) AS fees_collected,
                COALESCE(SUM(lt.penalty), 0) AS penalty_collected,
                COUNT(DISTINCT lt.loan_id) AS loans_collected,
                COUNT(*) AS payment_count
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND (lt.payment_apply_to IN ('full_payment', 'reloan_payment') OR lt.payment_apply_to IS NULL)
              AND lt.date BETWEEN ? AND ?
              AND l.status = 'disbursed'
        `, [office_id, startDate, endDate]);

        // 3. PARTIAL AMOUNT - Partial payments received
        // Sum of credits from partial payment transactions
        const [partialResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(lt.credit), 0) AS total_partial,
                COALESCE(SUM(lt.principal), 0) AS principal_partial,
                COALESCE(SUM(lt.interest), 0) AS interest_partial,
                COALESCE(SUM(lt.fee), 0) AS fees_partial,
                COALESCE(SUM(lt.penalty), 0) AS penalty_partial,
                COUNT(DISTINCT lt.loan_id) AS loans_with_partial,
                COUNT(*) AS partial_payment_count
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.payment_apply_to = 'part_payment'
              AND lt.date BETWEEN ? AND ?
        `, [office_id, startDate, endDate]);

        // 4. OVERDUE AMOUNT - Uncollected amounts past due date
        // Sum of unpaid amounts from schedules past due date
        const [overdueResult] = await pool.query(`
            SELECT 
                COALESCE(SUM(
                    lrs.total_due - 
                    COALESCE(lrs.principal_paid, 0) - 
                    COALESCE(lrs.interest_paid, 0) - 
                    COALESCE(lrs.fees_paid, 0) - 
                    COALESCE(lrs.penalty_paid, 0)
                ), 0) AS total_overdue,
                COALESCE(SUM(lrs.principal - COALESCE(lrs.principal_paid, 0)), 0) AS principal_overdue,
                COALESCE(SUM(lrs.interest - COALESCE(lrs.interest_paid, 0)), 0) AS interest_overdue,
                COALESCE(SUM(lrs.fees - COALESCE(lrs.fees_paid, 0)), 0) AS fees_overdue,
                COALESCE(SUM(lrs.penalty - COALESCE(lrs.penalty_paid, 0)), 0) AS penalty_overdue,
                COUNT(DISTINCT lrs.loan_id) AS loans_overdue,
                COUNT(*) AS overdue_installments
            FROM loan_repayment_schedules lrs
            JOIN loans l ON lrs.loan_id = l.id
            WHERE l.office_id = ?
              AND l.expected_first_repayment_date < CURDATE()
              AND l.status = 'disbursed'
        `, [office_id]);

        // 5. COMPLIANCE RATE - (Collected / Due) × 100
        const totalDue = parseFloat(dueResult[0].total_due) || 0;
        const totalCollected = parseFloat(collectedResult[0].total_collected) || 0;
        const totalPartial = parseFloat(partialResult[0].total_partial) || 0;
        const totalOverdue = parseFloat(overdueResult[0].total_overdue) || 0;
        
        // Compliance calculation: (Collected / Due) × 100
        const complianceRate = totalDue > 0 ? ((totalCollected / totalDue) * 100).toFixed(2) : 0;

        // Get total collected (including partial) for overall collection
        const totalAllCollected = totalCollected + totalPartial;
        const overallCollectionRate = totalDue > 0 ? ((totalAllCollected / totalDue) * 100).toFixed(2) : 0;

        // Get collection breakdown by loan officer
        const [officerBreakdown] = await pool.query(`
            SELECT 
                u.id AS officer_id,
                CONCAT(u.first_name, ' ', u.last_name) AS officer_name,
                COALESCE(SUM(lt.credit), 0) AS total_collected,
                COUNT(DISTINCT lt.loan_id) AS loans_collected,
                COUNT(*) AS payment_count
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            JOIN users u ON l.loan_officer_id = u.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.date BETWEEN ? AND ?
              AND lt.reversed = 0
              AND lt.status = 'approved'
              AND l.status IN ('disbursed', 'closed')
            GROUP BY u.id, u.first_name, u.last_name
            ORDER BY total_collected DESC
        `, [office_id, startDate, endDate]);

        // Get monthly trend for the period
        const [monthlyTrend] = await pool.query(`
            SELECT 
                DATE_FORMAT(lt.date, '%Y-%m') AS month,
                COALESCE(SUM(lt.credit), 0) AS monthly_collected,
                COUNT(*) AS payment_count
            FROM loan_transactions lt
            JOIN loans l ON lt.loan_id = l.id
            WHERE l.office_id = ?
              AND lt.transaction_type = 'repayment'
              AND lt.date BETWEEN ? AND ?
              AND lt.reversed = 0
              AND lt.status = 'approved'
              AND l.status IN ('disbursed', 'closed', 'paid')
            GROUP BY DATE_FORMAT(lt.date, '%Y-%m')
            ORDER BY month DESC
        `, [office_id, startDate, endDate]);

        // Get expected vs collected monthly comparison
        const [expectedMonthly] = await pool.query(`
            SELECT 
                DATE_FORMAT(lrs.due_date, '%Y-%m') AS month,
                COALESCE(SUM(lrs.total_due), 0) AS monthly_expected
            FROM loan_repayment_schedules lrs
            JOIN loans l ON lrs.loan_id = l.id
            WHERE l.office_id = ?
              AND lrs.due_date BETWEEN ? AND ?
              AND l.status IN ('disbursed', 'closed', 'paid')
            GROUP BY DATE_FORMAT(lrs.due_date, '%Y-%m')
            ORDER BY month DESC
        `, [office_id, startDate, endDate]);

        // Build response
        const responseData = {
            metric: "Collections Waterfall",
            office_id: parseInt(office_id),
            office_name: branchInfoResult[0].name,
            period: {
                start_date: startDate,
                end_date: endDate
            },
            currency: "ZMW",
            summary: {
                due: {
                    total: totalDue,
                    formatted: `ZMW ${totalDue.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                    breakdown: {
                        principal: parseFloat(dueResult[0].principal_due) || 0,
                        interest: parseFloat(dueResult[0].interest_due) || 0,
                        fees: parseFloat(dueResult[0].fees_due) || 0,
                        penalty: parseFloat(dueResult[0].penalty_due) || 0
                    },
                    loans_count: dueResult[0].loans_with_due,
                    installments_count: dueResult[0].total_installments
                },
                collected: {
                    total: totalCollected,
                    formatted: `ZMW ${totalCollected.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                    breakdown: {
                        principal: parseFloat(collectedResult[0].principal_collected) || 0,
                        interest: parseFloat(collectedResult[0].interest_collected) || 0,
                        fees: parseFloat(collectedResult[0].fees_collected) || 0,
                        penalty: parseFloat(collectedResult[0].penalty_collected) || 0
                    },
                    loans_count: collectedResult[0].loans_collected,
                    payments_count: collectedResult[0].payment_count
                },
                partial: {
                    total: totalPartial,
                    formatted: `ZMW ${totalPartial.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                    breakdown: {
                        principal: parseFloat(partialResult[0].principal_partial) || 0,
                        interest: parseFloat(partialResult[0].interest_partial) || 0,
                        fees: parseFloat(partialResult[0].fees_partial) || 0,
                        penalty: parseFloat(partialResult[0].penalty_partial) || 0
                    },
                    loans_count: partialResult[0].loans_with_partial,
                    payments_count: partialResult[0].partial_payment_count
                },
                overdue: {
                    total: totalOverdue,
                    formatted: `ZMW ${totalOverdue.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                    breakdown: {
                        principal: parseFloat(overdueResult[0].principal_overdue) || 0,
                        interest: parseFloat(overdueResult[0].interest_overdue) || 0,
                        fees: parseFloat(overdueResult[0].fees_overdue) || 0,
                        penalty: parseFloat(overdueResult[0].penalty_overdue) || 0
                    },
                    loans_count: overdueResult[0].loans_overdue,
                    installments_count: overdueResult[0].overdue_installments
                },
                compliance: {
                    rate: parseFloat(complianceRate),
                    formatted: `${complianceRate}%`,
                    status: parseFloat(complianceRate) >= 95 ? 'excellent' :
                            parseFloat(complianceRate) >= 80 ? 'good' :
                            parseFloat(complianceRate) >= 70 ? 'average' : 'needs_attention'
                }
            },
            analysis: {
                total_collections: totalAllCollected,
                total_collections_formatted: `ZMW ${totalAllCollected.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                overall_collection_rate: parseFloat(overallCollectionRate),
                collection_gap: totalDue - totalCollected,
                collection_gap_formatted: `ZMW ${Math.max(0, totalDue - totalCollected).toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                uncollected_amount: Math.max(0, totalDue - totalAllCollected),
                uncollected_formatted: `ZMW ${Math.max(0, totalDue - totalAllCollected).toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            },
            officer_breakdown: officerBreakdown.map(officer => ({
                officer_id: officer.officer_id,
                officer_name: officer.officer_name,
                total_collected: parseFloat(officer.total_collected) || 0,
                formatted: `ZMW ${(parseFloat(officer.total_collected) || 0).toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                loans_collected: officer.loans_collected,
                payment_count: officer.payment_count
            })),
            monthly_trend: monthlyTrend.map(month => ({
                month: month.month,
                collected: parseFloat(month.monthly_collected) || 0,
                formatted: `ZMW ${(parseFloat(month.monthly_collected) || 0).toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                payment_count: month.payment_count
            })),
            expected_monthly: expectedMonthly.map(month => ({
                month: month.month,
                expected: parseFloat(month.monthly_expected) || 0,
                formatted: `ZMW ${(parseFloat(month.monthly_expected) || 0).toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            }))
        };

        // Response
        return res.json({
            success: true,
            data: responseData
        });

    } catch (err) {
        console.error('Error calculating Collections Waterfall:', err);
        return res.status(500).json({
            success: false,
            error: "Failed to calculate Collections Waterfall",
            message: err.message
        });
    }
});

// ======================================
// HEADLINES
// ======================================


app.listen(5000,()=>{
    console.log('Server is up and running');
})