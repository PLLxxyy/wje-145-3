import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type GameRecord, type GameHistoryStats } from '../api';
import { DifficultyTag } from '../components/Shared';

function formatDuration(minutes: number | null | undefined): string {
  if (!minutes) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}分钟`;
  if (m === 0) return `${h}小时`;
  return `${h}小时${m}分钟`;
}

export default function GameHistory() {
  const [records, setRecords] = useState<GameRecord[]>([]);
  const [stats, setStats] = useState<GameHistoryStats>({ total_games: 0, unique_scripts: 0 });
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    api.getMyGameHistory()
      .then(data => {
        setRecords(data.records);
        setStats(data.stats);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ textAlign: 'center', padding: '4rem', color: '#808098' }}>加载中...</div>;

  return (
    <div>
      <h1 className="page-title">游戏历史</h1>
      <p className="page-subtitle">记录你玩过的每一场剧本杀</p>

      <div className="stats-grid" style={{ marginBottom: '2rem' }}>
        <div className="stat-card">
          <div className="stat-value">{stats.total_games}</div>
          <div className="stat-label">已玩场次</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.unique_scripts}</div>
          <div className="stat-label">体验剧本数</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">
            {records.length > 0
              ? records.reduce((sum, r) => sum + (r.actual_duration || r.script_duration || 0), 0)
              : 0}
          </div>
          <div className="stat-label">总游戏时长（分钟）</div>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="empty-state">
          <p>还没有游戏记录</p>
          <span style={{ fontSize: '0.9rem' }}>
            完成第一局后，店长会为你登记游戏记录
          </span>
        </div>
      ) : (
        records.map(record => {
          const isExpanded = expandedId === record.id;
          return (
            <div key={record.id} className="group-card" style={{ marginBottom: '1rem' }}>
              <div
                style={{
                  flex: 1, minWidth: 250, cursor: 'pointer',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                  flexWrap: 'wrap', gap: '1rem', width: '100%',
                }}
                onClick={() => setExpandedId(isExpanded ? null : record.id)}
              >
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                    <div style={{ fontSize: '1.15rem', fontWeight: 600, color: '#fff' }}>
                      {record.script_title ? (
                        record.script_id ? (
                          <Link
                            to={`/scripts/${record.script_id}`}
                            style={{ color: '#fff', textDecoration: 'none' }}
                            onClick={e => e.stopPropagation()}
                          >
                            {record.script_title}
                          </Link>
                        ) : record.script_title
                      ) : '（未指定剧本）'}
                    </div>
                    {record.script_difficulty && (
                      <DifficultyTag difficulty={record.script_difficulty} />
                    )}
                  </div>
                  <div style={{ color: '#a0a0b8', fontSize: '0.9rem', marginBottom: '0.5rem' }}>
                    {record.room_name && <span>{record.room_name} · </span>}
                    <span>{record.actual_date}</span>
                    <span> · {record.actual_time_slot}</span>
                    {(record.actual_duration || record.script_duration) && (
                      <span> · {formatDuration(record.actual_duration || record.script_duration)}</span>
                    )}
                    {record.dm_nickname && <span> · DM：{record.dm_nickname}</span>}
                  </div>
                  <div className="group-meta">
                    <span className="card-tag">{record.players?.length || 0} 人参与</span>
                    {record.players?.some(p => p.is_dm) && (
                      <span className="card-tag tag-price">
                        DM：{record.players.find(p => p.is_dm)?.nickname}
                      </span>
                    )}
                  </div>
                </div>
                <div style={{
                  color: isExpanded ? '#e94560' : '#808098',
                  fontSize: '0.85rem',
                  transition: 'all 0.2s',
                  transform: isExpanded ? 'rotate(180deg)' : 'none',
                }}>
                  ▼
                </div>
              </div>

              {isExpanded && (
                <div style={{ width: '100%', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <div style={{ fontSize: '0.95rem', fontWeight: 500, color: '#a0a0b8', marginBottom: '0.8rem' }}>
                    同场玩家
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                    {record.players?.map(p => (
                      <div
                        key={p.user_id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.4rem 0.8rem',
                          background: p.is_dm ? 'rgba(40,167,69,0.12)' : 'rgba(255,255,255,0.05)',
                          borderRadius: '20px',
                          border: p.is_dm ? '1px solid rgba(40,167,69,0.3)' : '1px solid rgba(255,255,255,0.06)',
                        }}
                      >
                        <span style={{ color: '#fff', fontSize: '0.88rem' }}>{p.nickname}</span>
                        {p.role_name && (
                          <span style={{
                            color: '#a0a0b8',
                            fontSize: '0.78rem',
                            padding: '0.05rem 0.4rem',
                            background: 'rgba(255,255,255,0.06)',
                            borderRadius: '10px',
                          }}>
                            {p.role_name}
                          </span>
                        )}
                        {p.is_dm && (
                          <span style={{
                            fontSize: '0.72rem',
                            color: '#28a745',
                            fontWeight: 600,
                            padding: '0.05rem 0.4rem',
                            background: 'rgba(40,167,69,0.15)',
                            borderRadius: '10px',
                          }}>
                            DM
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {record.notes && (
                    <div style={{ marginTop: '1rem' }}>
                      <div style={{ fontSize: '0.85rem', color: '#808098', marginBottom: '0.4rem' }}>店长备注</div>
                      <div style={{
                        padding: '0.8rem 1rem',
                        background: 'rgba(255,255,255,0.03)',
                        borderRadius: '10px',
                        color: '#a0a0b8',
                        fontSize: '0.9rem',
                        lineHeight: 1.6,
                      }}>
                        {record.notes}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
