function hasEnsembleCredit(appearance) {
  if (appearance.billingRole) return appearance.alsoEnsemble;
  return appearance.alsoEnsemble || /(?:\/\s*ensemble\s*(?:\/|$)|^\s*ensemble\s*\/)/i.test(appearance.roleRaw || '');
}

// Format the onstage role without changing the role used for grid and credit matching.
function castRoleLabel(label, alsoEnsemble, showTitle) {
  const tracks = String(label || 'Ensemble').split(/\s*\/\s*/).map(track => track.trim()).filter(Boolean);
  const named = tracks.filter(track => !/^ensemble$/i.test(track));
  if (!named.length) return 'Ensemble';

  const role = named.join(' / ');
  // Preserve ensemble classification while displaying the named track.
  if (showTitle === '& Juliet' || showTitle === 'Schmigadoon!') return role;
  const hasSuffix = named.length !== tracks.length || alsoEnsemble;
  return hasSuffix && !/\bensemble\b/i.test(role) ? role + '/ensemble' : role;
}
