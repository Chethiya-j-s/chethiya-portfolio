import { verifyAdmin } from './login.js';

export async function onRequestGet({ env }) {
  try {
    const row = await env.DB.prepare('SELECT * FROM profile WHERE id = 1').first();
    return Response.json(row || {});
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const p = await request.json();
    await env.DB.prepare(`
      INSERT INTO profile (
        id, avatar_url, cv_url, badge, name, bio, location,
        stat1_val, stat1_lbl, stat2_val, stat2_lbl, stat3_val, stat3_lbl,
        academics_desc, sports_desc, creative_desc, email, github, linkedin, perspectives
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        avatar_url = excluded.avatar_url,
        cv_url = excluded.cv_url,
        badge = excluded.badge,
        name = excluded.name,
        bio = excluded.bio,
        location = excluded.location,
        stat1_val = excluded.stat1_val,
        stat1_lbl = excluded.stat1_lbl,
        stat2_val = excluded.stat2_val,
        stat2_lbl = excluded.stat2_lbl,
        stat3_val = excluded.stat3_val,
        stat3_lbl = excluded.stat3_lbl,
        academics_desc = excluded.academics_desc,
        sports_desc = excluded.sports_desc,
        creative_desc = excluded.creative_desc,
        email = excluded.email,
        github = excluded.github,
        linkedin = excluded.linkedin,
        perspectives = excluded.perspectives
    `).bind(
      p.avatar_url || '', p.cv_url || '', p.badge || '', p.name || '', p.bio || '', p.location || '',
      p.stat1_val || '', p.stat1_lbl || '', p.stat2_val || '', p.stat2_lbl || '', p.stat3_val || '', p.stat3_lbl || '',
      p.academics_desc || '', p.sports_desc || '', p.creative_desc || '',
      p.email || '', p.github || '', p.linkedin || '', p.perspectives || ''
    ).run();

    return Response.json({ success: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}