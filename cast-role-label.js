function hasEnsembleCredit(appearance) {
  return appearance.alsoEnsemble || /(?:\/\s*ensemble\s*(?:\/|$)|^\s*ensemble\s*\/)/i.test(appearance.roleRaw || '');
}

// Format the onstage role without changing the role used for grid and credit matching.
function castRoleLabel(label, alsoEnsemble, showTitle) {
  const tracks = String(label || 'Ensemble').split(/\s*\/\s*/).map(track => track.trim()).filter(Boolean);
  const named = tracks.filter(track => !/^ensemble$/i.test(track));
  if (!named.length) return 'Ensemble';

  const role = named.join(' / ');
  // & Juliet names each Player track. Keep its ensemble classification for grouping.
  if (showTitle === '& Juliet') return role;
  const hasSuffix = named.length !== tracks.length || alsoEnsemble;
  return hasSuffix && !/\bensemble\b/i.test(role) ? role + '/ensemble' : role;
}
