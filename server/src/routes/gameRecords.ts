import { Router, Response } from 'express';
import db from '../db/database';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();

router.post('/', authMiddleware, (req: AuthRequest, res: Response): void => {
  if (req.userRole !== 'admin') {
    res.status(403).json({ error: '需要店长权限' });
    return;
  }

  const {
    script_id,
    room_id,
    booking_id,
    group_id,
    actual_date,
    actual_time_slot,
    actual_duration,
    dm_nickname,
    notes,
    players,
  } = req.body;

  if (!actual_date || !actual_time_slot) {
    res.status(400).json({ error: '请填写实际日期和时段' });
    return;
  }

  if (!players || !Array.isArray(players) || players.length === 0) {
    res.status(400).json({ error: '请至少添加一位参与玩家' });
    return;
  }

  const tx = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO game_records
        (script_id, room_id, booking_id, group_id, actual_date, actual_time_slot,
         actual_duration, dm_nickname, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      script_id || null,
      room_id || null,
      booking_id || null,
      group_id || null,
      actual_date,
      actual_time_slot,
      actual_duration || null,
      dm_nickname || '',
      notes || '',
      req.userId!
    );

    const recordId = result.lastInsertRowid;

    const insertPlayer = db.prepare(`
      INSERT INTO game_record_players (game_record_id, user_id, role_name, is_dm)
      VALUES (?, ?, ?, ?)
    `);

    for (const p of players) {
      insertPlayer.run(recordId, p.user_id, p.role_name || '', p.is_dm ? 1 : 0);
    }

    return recordId;
  });

  try {
    const recordId = tx();

    if (booking_id) {
      db.prepare("UPDATE bookings SET status = 'completed' WHERE id = ?").run(booking_id);
    }
    if (group_id) {
      db.prepare("UPDATE group_invitations SET status = 'closed' WHERE id = ?").run(group_id);
    }

    const record = db.prepare(`
      SELECT gr.*, s.title as script_title, r.name as room_name,
        u.nickname as creator_name
      FROM game_records gr
      LEFT JOIN scripts s ON gr.script_id = s.id
      LEFT JOIN rooms r ON gr.room_id = r.id
      LEFT JOIN users u ON gr.created_by = u.id
      WHERE gr.id = ?
    `).get(recordId);

    const players = db.prepare(`
      SELECT grp.*, u.nickname as nickname, u.username as username
      FROM game_record_players grp
      JOIN users u ON grp.user_id = u.id
      WHERE grp.game_record_id = ?
    `).all(recordId);

    res.json({ record: { ...record, players } });
  } catch (e: any) {
    res.status(400).json({ error: e.message || '登记失败，请检查玩家是否重复' });
  }
});

router.get('/admin', authMiddleware, (req: AuthRequest, res: Response): void => {
  if (req.userRole !== 'admin') {
    res.status(403).json({ error: '需要店长权限' });
    return;
  }

  const date = (req.query.date as string) || '';

  let sql = `
    SELECT gr.*, s.title as script_title, r.name as room_name,
      (SELECT COUNT(*) FROM game_record_players grp WHERE grp.game_record_id = gr.id) as player_count
    FROM game_records gr
    LEFT JOIN scripts s ON gr.script_id = s.id
    LEFT JOIN rooms r ON gr.room_id = r.id
  `;
  const params: any[] = [];

  if (date) {
    sql += ' WHERE gr.actual_date = ?';
    params.push(date);
  }

  sql += ' ORDER BY gr.actual_date DESC, gr.actual_time_slot DESC';

  const records = db.prepare(sql).all(...params);
  res.json({ records });
});

router.get('/my', authMiddleware, (req: AuthRequest, res: Response): void => {
  const records = db.prepare(`
    SELECT gr.*, s.title as script_title, r.name as room_name,
      s.difficulty as script_difficulty, s.duration as script_duration
    FROM game_records gr
    JOIN game_record_players grp ON grp.game_record_id = gr.id
    LEFT JOIN scripts s ON gr.script_id = s.id
    LEFT JOIN rooms r ON gr.room_id = r.id
    WHERE grp.user_id = ?
    ORDER BY gr.actual_date DESC, gr.actual_time_slot DESC
  `).all(req.userId!);

  const result = records.map((rec: any) => {
    const players = db.prepare(`
      SELECT grp.*, u.nickname as nickname
      FROM game_record_players grp
      JOIN users u ON grp.user_id = u.id
      WHERE grp.game_record_id = ?
      ORDER BY grp.is_dm DESC, grp.id ASC
    `).all(rec.id);
    return { ...rec, players };
  });

  const totalGames = result.length;
  const scriptCounts: Record<number, number> = {};
  result.forEach((r: any) => {
    if (r.script_id) {
      scriptCounts[r.script_id] = (scriptCounts[r.script_id] || 0) + 1;
    }
  });
  const uniqueScripts = Object.keys(scriptCounts).length;

  res.json({ records: result, stats: { total_games: totalGames, unique_scripts: uniqueScripts } });
});

router.get('/:id', authMiddleware, (req: AuthRequest, res: Response): void => {
  const record = db.prepare(`
    SELECT gr.*, s.title as script_title, r.name as room_name,
      s.difficulty as script_difficulty, s.duration as script_duration,
      s.description as script_description
    FROM game_records gr
    LEFT JOIN scripts s ON gr.script_id = s.id
    LEFT JOIN rooms r ON gr.room_id = r.id
    WHERE gr.id = ?
  `).get(req.params.id) as any;

  if (!record) {
    res.status(404).json({ error: '记录不存在' });
    return;
  }

  if (req.userRole !== 'admin') {
    const isPlayer = db.prepare(
      'SELECT id FROM game_record_players WHERE game_record_id = ? AND user_id = ?'
    ).get(req.params.id, req.userId!);
    if (!isPlayer) {
      res.status(403).json({ error: '无权查看该记录' });
      return;
    }
  }

  const players = db.prepare(`
    SELECT grp.*, u.nickname as nickname, u.username as username
    FROM game_record_players grp
    JOIN users u ON grp.user_id = u.id
    WHERE grp.game_record_id = ?
    ORDER BY grp.is_dm DESC, grp.id ASC
  `).all(req.params.id);

  res.json({ record: { ...record, players } });
});

router.get('/admin/users', authMiddleware, (req: AuthRequest, res: Response): void => {
  if (req.userRole !== 'admin') {
    res.status(403).json({ error: '需要店长权限' });
    return;
  }

  const keyword = ((req.query.keyword as string) || '').trim();

  let sql = 'SELECT id, username, nickname, role FROM users WHERE role = ?';
  const params: any[] = ['player'];

  if (keyword) {
    sql += ' AND (nickname LIKE ? OR username LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`);
  }

  sql += ' ORDER BY nickname ASC LIMIT 50';

  const users = db.prepare(sql).all(...params);
  res.json({ users });
});

export default router;
