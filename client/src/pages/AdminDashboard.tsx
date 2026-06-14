import React, { useEffect, useState, useMemo } from 'react';
import { api, type AdminStats, type Script, type Room, type User, type GameRecord, type Booking } from '../api';
import { DifficultyTag } from '../components/Shared';

const TIME_SLOTS = [
  '10:00-12:00', '12:00-14:00', '14:00-16:00',
  '16:00-18:00', '18:00-20:00', '20:00-22:00',
  '10:00-13:00', '13:00-16:00', '16:00-19:00', '19:00-22:00',
  '14:00-17:00', '17:00-20:30', '19:00-22:30',
];

type TabType = 'bookings' | 'records';

interface SelectedPlayer {
  user_id: number;
  nickname: string;
  username: string;
  role_name: string;
  is_dm: boolean;
}

export default function AdminDashboard() {
  const [tab, setTab] = useState<TabType>('bookings');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);

  const [scripts, setScripts] = useState<Script[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [gameRecords, setGameRecords] = useState<GameRecord[]>([]);

  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const [formScriptId, setFormScriptId] = useState<number | ''>('');
  const [formRoomId, setFormRoomId] = useState<number | ''>('');
  const [formBookingId, setFormBookingId] = useState<number | null>(null);
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formTimeSlot, setFormTimeSlot] = useState('');
  const [formDuration, setFormDuration] = useState<number | ''>('');
  const [formDm, setFormDm] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [selectedPlayers, setSelectedPlayers] = useState<SelectedPlayer[]>([]);

  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const loadBookings = async (d?: string) => {
    setLoading(true);
    try {
      const data = await api.getAdminBookings(d || date);
      setStats(data);
    } catch {} finally { setLoading(false); }
  };

  const loadRecords = async (d?: string) => {
    try {
      const { records } = await api.getAdminGameRecords(d || date);
      setGameRecords(records);
    } catch {}
  };

  const loadBase = async () => {
    try {
      const [{ scripts: sc }, { rooms: rm }] = await Promise.all([
        api.getScripts(),
        api.getRooms(),
      ]);
      setScripts(sc);
      setRooms(rm);
    } catch {}
  };

  useEffect(() => { loadBase(); }, []);

  useEffect(() => {
    if (tab === 'bookings') loadBookings();
    else loadRecords();
  }, [tab, date]);

  const doSearch = async (kw: string) => {
    if (!kw.trim()) { setSearchResults([]); return; }
    setSearchLoading(true);
    try {
      const { users } = await api.searchPlayers(kw);
      setSearchResults(users);
    } catch { setSearchResults([]); }
    finally { setSearchLoading(false); }
  };

  const handleBookingQuickFill = (b: Booking) => {
    setFormScriptId(b.script_id || '');
    setFormRoomId(b.room_id || '');
    setFormBookingId(b.id);
    setFormDate(b.date);
    setFormTimeSlot(b.time_slot);
    if (b.script_id) {
      const sc = scripts.find(s => s.id === b.script_id);
      if (sc) setFormDuration(sc.duration);
    }
    setShowForm(true);
    setTab('records');
  };

  const addPlayer = (u: User) => {
    if (selectedPlayers.find(p => p.user_id === u.id)) return;
    setSelectedPlayers([...selectedPlayers, {
      user_id: u.id, nickname: u.nickname, username: u.username,
      role_name: '', is_dm: false,
    }]);
    setSearchKeyword('');
    setSearchResults([]);
  };

  const removePlayer = (uid: number) => {
    setSelectedPlayers(selectedPlayers.filter(p => p.user_id !== uid));
  };

  const togglePlayerDm = (uid: number) => {
    setSelectedPlayers(selectedPlayers.map(p =>
      p.user_id === uid ? { ...p, is_dm: !p.is_dm } : p
    ));
  };

  const updatePlayerRole = (uid: number, role: string) => {
    setSelectedPlayers(selectedPlayers.map(p =>
      p.user_id === uid ? { ...p, role_name: role } : p
    ));
  };

  const resetForm = () => {
    setFormScriptId('');
    setFormRoomId('');
    setFormBookingId(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormTimeSlot('');
    setFormDuration('');
    setFormDm('');
    setFormNotes('');
    setSelectedPlayers([]);
    setSearchKeyword('');
    setSearchResults([]);
    setFormError('');
    setFormSuccess('');
  };

  const handleSubmit = async () => {
    setFormError('');
    if (!formDate || !formTimeSlot) { setFormError('请填写日期和时段'); return; }
    if (selectedPlayers.length === 0) { setFormError('请至少添加一位参与玩家'); return; }

    setSubmitting(true);
    try {
      await api.createGameRecord({
        script_id: formScriptId || null,
        room_id: formRoomId || null,
        booking_id: formBookingId,
        actual_date: formDate,
        actual_time_slot: formTimeSlot,
        actual_duration: formDuration || null,
        dm_nickname: formDm,
        notes: formNotes,
        players: selectedPlayers.map(p => ({
          user_id: p.user_id,
          role_name: p.role_name,
          is_dm: p.is_dm,
        })),
      });
      setFormSuccess('登记成功！');
      setTimeout(() => {
        setShowForm(false);
        resetForm();
        loadRecords();
      }, 1200);
    } catch (err: any) {
      setFormError(err.message);
    } finally { setSubmitting(false); }
  };

  const todayBookings = useMemo(() => stats?.bookings || [], [stats]);
  const pendingBookings = useMemo(() =>
    todayBookings.filter(b => b.status === 'confirmed'), [todayBookings]);

  return (
    <div>
      <h1 className="page-title">店长后台</h1>
      <p className="page-subtitle">查看预约管理、登记实玩记录</p>

      <div className="tabs" style={{ marginBottom: '1.5rem' }}>
        <button className={`tab ${tab === 'bookings' ? 'active' : ''}`} onClick={() => setTab('bookings')}>
          预约管理
        </button>
        <button className={`tab ${tab === 'records' ? 'active' : ''}`} onClick={() => setTab('records')}>
          实玩记录
        </button>
      </div>

      <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <label className="form-label" style={{ margin: 0 }}>查看日期：</label>
        <input
          className="form-input"
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
          style={{ maxWidth: '200px' }}
        />
        {tab === 'records' && (
          <button className="btn btn-primary" onClick={() => { resetForm(); setShowForm(true); }}>
            + 登记实玩
          </button>
        )}
      </div>

      {tab === 'bookings' && (
        <>
          {loading && !stats && <div style={{ textAlign: 'center', padding: '4rem', color: '#808098' }}>加载中...</div>}

          {stats && (
            <>
              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-value">{stats.total_rooms}</div>
                  <div className="stat-label">可用房间总数</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{stats.booked_rooms}</div>
                  <div className="stat-label">已预约房间数</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{stats.usage_rate}%</div>
                  <div className="stat-label">房间使用率</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{stats.bookings.length}</div>
                  <div className="stat-label">当日预约数</div>
                </div>
              </div>

              <div className="detail-section">
                <h3>房间使用状况</h3>
                <div className="usage-bar">
                  {stats.room_usage.map(room => (
                    <div key={room.id} className="usage-item">
                      <span className={`usage-dot ${room.is_booked ? 'booked' : 'free'}`} />
                      <span style={{ color: room.is_booked ? '#e94560' : '#28a745' }}>
                        {room.name}
                      </span>
                      <span style={{ color: '#808098', fontSize: '0.8rem' }}>
                        {room.is_booked ? '已约' : '空闲'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="detail-section">
                <h3>今日预约列表 ({pendingBookings.length})</h3>
                {pendingBookings.length === 0 ? (
                  <p style={{ color: '#808098' }}>当日暂无预约</p>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>玩家</th>
                        <th>房间</th>
                        <th>剧本</th>
                        <th>时段</th>
                        <th>状态</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingBookings.map(b => (
                        <tr key={b.id}>
                          <td style={{ color: '#fff' }}>{b.user_nickname || '-'}</td>
                          <td>{b.room_name}</td>
                          <td>{b.script_title || '未指定'}</td>
                          <td>{b.time_slot}</td>
                          <td><span style={{ color: '#28a745' }}>已确认</span></td>
                          <td>
                            <button
                              className="btn btn-success btn-small"
                              onClick={() => handleBookingQuickFill(b)}
                            >
                              登记实玩
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </>
      )}

      {tab === 'records' && (
        <>
          <div className="detail-section">
            <h3>{date} 实玩记录 ({gameRecords.length})</h3>
            {gameRecords.length === 0 ? (
              <p style={{ color: '#808098' }}>当日暂无实玩记录，点击右上角"登记实玩"添加</p>
            ) : (
              gameRecords.map(gr => (
                <div key={gr.id} className="group-card" style={{ marginBottom: '1rem' }}>
                  <div className="group-info">
                    <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#fff', marginBottom: '0.4rem' }}>
                      {gr.script_title || '（未指定剧本）'}
                    </div>
                    <div style={{ color: '#a0a0b8', fontSize: '0.9rem', marginBottom: '0.5rem' }}>
                      {gr.room_name || '未指定房间'} · {gr.actual_time_slot}
                      {gr.actual_duration ? ` · ${gr.actual_duration}分钟` : ''}
                      {gr.dm_nickname ? ` · DM：${gr.dm_nickname}` : ''}
                    </div>
                    <div className="group-meta">
                      <span className="card-tag">{gr.actual_date}</span>
                      <span className="card-tag">{gr.player_count || 0} 人参与</span>
                      {gr.notes && <span className="card-tag">备注：{gr.notes}</span>}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {showForm && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="modal" style={{ maxWidth: '620px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-title">登记实玩信息</div>

            {formError && <div className="form-error">{formError}</div>}
            {formSuccess && <div className="form-success">{formSuccess}</div>}

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">剧本</label>
                <select
                  className="form-select"
                  value={formScriptId}
                  onChange={e => {
                    const v = e.target.value;
                    setFormScriptId(v ? Number(v) : '');
                    if (v) {
                      const sc = scripts.find(s => s.id === Number(v));
                      if (sc && !formDuration) setFormDuration(sc.duration);
                    }
                  }}
                >
                  <option value="">-- 选择剧本 --</option>
                  {scripts.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">房间</label>
                <select
                  className="form-select"
                  value={formRoomId}
                  onChange={e => setFormRoomId(e.target.value ? Number(e.target.value) : '')}
                >
                  <option value="">-- 选择房间 --</option>
                  {rooms.filter(r => r.status === 'available').map(r => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">实玩日期</label>
                <input
                  className="form-input"
                  type="date"
                  value={formDate}
                  onChange={e => setFormDate(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">时段</label>
                <select
                  className="form-select"
                  value={formTimeSlot}
                  onChange={e => setFormTimeSlot(e.target.value)}
                >
                  <option value="">-- 选择时段 --</option>
                  {TIME_SLOTS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">时长（分钟）</label>
                <input
                  className="form-input"
                  type="number"
                  placeholder="如 180"
                  value={formDuration}
                  onChange={e => setFormDuration(e.target.value ? Number(e.target.value) : '')}
                />
              </div>
              <div className="form-group">
                <label className="form-label">DM 姓名</label>
                <input
                  className="form-input"
                  placeholder="主持人/DM"
                  value={formDm}
                  onChange={e => setFormDm(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">备注</label>
              <textarea
                className="form-textarea"
                placeholder="店长备注信息"
                value={formNotes}
                onChange={e => setFormNotes(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">参与玩家（{selectedPlayers.length}）</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="form-input"
                  placeholder="搜索玩家昵称或用户名"
                  value={searchKeyword}
                  onChange={e => {
                    setSearchKeyword(e.target.value);
                    doSearch(e.target.value);
                  }}
                />
                {searchKeyword && searchResults.length > 0 && (
                  <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10,
                    background: '#1a1a2e', border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '10px', marginTop: '4px', maxHeight: '200px', overflowY: 'auto',
                  }}>
                    {searchLoading && <div style={{ padding: '0.8rem', color: '#808098' }}>搜索中...</div>}
                    {searchResults.map(u => (
                      <div
                        key={u.id}
                        onClick={() => addPlayer(u)}
                        style={{
                          padding: '0.6rem 1rem', cursor: 'pointer',
                          borderBottom: '1px solid rgba(255,255,255,0.04)',
                        }}
                      >
                        <div style={{ color: '#fff' }}>{u.nickname}</div>
                        <div style={{ fontSize: '0.8rem', color: '#808098' }}>@{u.username}</div>
                      </div>
                    ))}
                  </div>
                )}
                {searchKeyword && !searchLoading && searchResults.length === 0 && (
                  <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10,
                    background: '#1a1a2e', border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '10px', marginTop: '4px', padding: '0.8rem',
                    color: '#808098', fontSize: '0.85rem',
                  }}>未找到匹配的玩家</div>
                )}
              </div>
            </div>

            {selectedPlayers.length > 0 && (
              <div style={{ marginBottom: '1rem' }}>
                {selectedPlayers.map((p, idx) => (
                  <div key={p.user_id} style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr auto auto',
                    gap: '0.5rem',
                    alignItems: 'center',
                    padding: '0.6rem',
                    background: 'rgba(255,255,255,0.03)',
                    borderRadius: '8px',
                    marginBottom: '0.4rem',
                  }}>
                    <div>
                      <div style={{ color: '#fff', fontSize: '0.9rem' }}>{p.nickname}</div>
                      <div style={{ fontSize: '0.75rem', color: '#808098' }}>@{p.username}</div>
                    </div>
                    <input
                      className="form-input"
                      style={{ padding: '0.4rem 0.6rem', fontSize: '0.85rem' }}
                      placeholder="角色名（可选）"
                      value={p.role_name}
                      onChange={e => updatePlayerRole(p.user_id, e.target.value)}
                    />
                    <button
                      className={`btn btn-small ${p.is_dm ? 'btn-success' : 'btn-secondary'}`}
                      onClick={() => togglePlayerDm(p.user_id)}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      {p.is_dm ? '✓ DM' : '设为DM'}
                    </button>
                    <button
                      className="btn btn-danger btn-small"
                      onClick={() => removePlayer(p.user_id)}
                    >
                      移除
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => { setShowForm(false); resetForm(); }}>
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSubmit}
                disabled={submitting || !!formSuccess}
              >
                {submitting ? '提交中...' : formSuccess ? '成功！' : '确认登记'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
