// Versión vigente de los Términos y de la Política de privacidad.
// Cámbiala (formato AAAA-MM-DD) cada vez que cambie el texto legal: las cuentas
// existentes tendrán que volver a aceptarlo la próxima vez que abran Have a Bite.
export const termsVersion = '2026-12-14';

// Edad mínima para crear una cuenta (decisión D-4 de AUDITORIA.md). Por defecto, 16.
export function minimumAge(env = process.env) {
  const value = Number(env.HAB_MIN_AGE);
  return Number.isInteger(value) && value >= 13 && value <= 18 ? value : 16;
}

export function legalConfig(env = process.env) {
  return { termsVersion, minimumAge: minimumAge(env) };
}

// Comprueba la aceptación que acompaña a cualquier alta (correo, perfil sin correo, Google o Apple).
export function requireConsent(body, env = process.env) {
  if (body?.acceptTerms !== termsVersion) {
    throw Error('Acepta los Términos y la Política de privacidad para continuar.');
  }
  if (body?.ageConfirmed !== true) {
    throw Error('Necesitas tener al menos ' + minimumAge(env) + ' años para crear una cuenta.');
  }
  return { version: termsVersion, minimumAge: minimumAge(env) };
}
