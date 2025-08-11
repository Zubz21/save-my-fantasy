import { useEffect, useState } from 'react';

export default function Players() {
  const [players, setPlayers] = useState<any[]>([]);
  const [position, setPosition] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const params = new URLSearchParams();
    if (position) params.set('position', position);
    if (search) params.set('search', search);
    fetch(`/api/players?${params.toString()}`)
      .then((r) => r.json())
      .then(setPlayers);
  }, [position, search]);

  return (
    <div>
      <h2>Players</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <select value={position} onChange={(e) => setPosition(e.target.value)}>
          <option value="">All</option>
          <option>QB</option>
          <option>RB</option>
          <option>WR</option>
          <option>TE</option>
          <option>K</option>
          <option>DST</option>
        </select>
        <input placeholder="Search name" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
        {players.map((p) => (
          <div key={p.id} style={{ border: '1px solid #ddd', padding: 8, borderRadius: 8 }}>
            <div style={{ fontWeight: 600 }}>{p.name}</div>
            <div>
              {p.position} • {p.team}
            </div>
            <div>Proj: {p.projection ?? '-'} • Rank: {p.rank ?? '-'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}