const fs = require('fs');
const path = require('path');

async function syncAllProviders() {
  const hdr = { 'User-Agent': 'AsyncProviderSync/1.0' };
  const dataDir = path.join(__dirname, '..', 'data');

  // 1. ChickenKingsVault (skibbsz/ChickenKingsVault)
  const ckvJs = await fetch('https://cdn.jsdelivr.net/gh/skibbsz/ChickenKingsVault@main/games.js').then(r => r.text());
  const ckv = [];
  const re = /<a[^>]*href=["']([^"']+)["'][^>]*>[\s\S]*?<img[^>]*src=["']([^"']+)["'][^>]*>[\s\S]*?<div>([\s\S]*?)<\/div>[\s\S]*?<\/a>/gi;
  let m;
  while ((m = re.exec(ckvJs)) !== null) {
    const file = m[1].replace(/^\/?gamefiles\//i, '');
    const img = m[2].replace(/^\/?gameimages\//i, '');
    const name = m[3].replace(/<[^>]+>/g, '').trim();
    if (name && file) {
      ckv.push({
        id: 'ckv-' + ckv.length,
        name,
        image: img ? `https://cdn.jsdelivr.net/gh/skibbsz/ChickenKingsVault@main/gameimages/${img}` : '',
        launch_url: `/stream/ckv/${file}`,
        provider: 'ChickenKingsVault',
        group: 'ChickenKingsVault'
      });
    }
  }
  fs.writeFileSync(path.join(dataDir, 'ckv-games.json'), JSON.stringify(ckv));

  // 2. Selenite (selenite.cc)
  const sel = await fetch('https://selenite.cc/resources/games.json').then(r => r.json());
  const selenite = (Array.isArray(sel) ? sel : []).map((g, i) => {
    const dir = String(g.directory || g.dir || '').replace(/^\/+/, '');
    const img = String(g.image || g.img || '').replace(/^\/+/, '');
    return {
      id: 'selenite-' + i,
      name: g.name || g.title || dir,
      image: img ? `https://selenite.cc/resources/semag/${dir}/${img}` : '',
      launch_url: `/stream/selenite/resources/semag/${dir}/index.html`,
      provider: 'Selenite',
      group: 'Selenite'
    };
  }).filter(x => x.name && x.launch_url !== '/stream/selenite/resources/semag//index.html');
  fs.writeFileSync(path.join(dataDir, 'selenite-games.json'), JSON.stringify(selenite));

  // 3. Seraph (a456pur/seraph)
  const dirs = await fetch('https://api.github.com/repos/a456pur/seraph/contents/games', { headers: hdr }).then(r => r.json());
  const seraph = (Array.isArray(dirs) ? dirs : [])
    .filter(d => d.type === 'dir' && !d.name.startsWith('.'))
    .map((d, i) => ({
      id: 'seraph-' + i,
      name: d.name.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      image: `https://cdn.jsdelivr.net/gh/a456pur/seraph@main/images/thumbnails/${d.name}.jpg`,
      launch_url: `/stream/seraph/${d.name}/index.html`,
      provider: 'Seraph',
      group: 'Seraph'
    }));
  fs.writeFileSync(path.join(dataDir, 'seraph-games.json'), JSON.stringify(seraph));

  // 4. UGS (bubbls/ugs-singlefile)
  const tree = await fetch('https://api.github.com/repos/bubbls/ugs-singlefile/git/trees/main?recursive=1', { headers: hdr }).then(r => r.json());
  const ugs = (Array.isArray(tree?.tree) ? tree.tree : [])
    .filter(n => n.type === 'blob' && n.path.startsWith('UGS-Files/') && n.path.endsWith('.html'))
    .map((n, i) => {
      const fname = n.path.slice('UGS-Files/'.length);
      const cleanName = decodeURIComponent(fname).replace(/\.html$/i, '').replace(/^(cl|bg)/i, '').replace(/[-_]+/g, ' ').trim();
      return {
        id: 'ugs-' + i,
        name: cleanName || fname,
        image: '',
        launch_url: `/stream/ugs/${encodeURI(fname)}`,
        provider: 'UGS',
        group: 'UGS'
      };
    });
  fs.writeFileSync(path.join(dataDir, 'ugs-games.json'), JSON.stringify(ugs));

  return { ckv: ckv.length, selenite: selenite.length, seraph: seraph.length, ugs: ugs.length };
}

if (require.main === module) {
  syncAllProviders().then(res => console.log('Synced:', res)).catch(e => { console.error(e); process.exit(1); });
}

module.exports = { syncAllProviders };
