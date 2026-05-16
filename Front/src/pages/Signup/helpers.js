/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup\helpers.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

export const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const RE_PHONE = /^[0-9]+$/;

export const getPasswordStrength = (password) => {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { level: 'Faible', color: '#EF4444', width: '25%' };
  if (score === 2) return { level: 'Moyen', color: '#F59E0B', width: '55%' };
  if (score === 3) return { level: 'Bon', color: '#3B82F6', width: '78%' };
  return { level: 'Fort', color: '#22C55E', width: '100%' };
};

export const validateField = (name, value, formData) => {
  switch (name) {
    case 'firstName':
      return value.trim().length < 2 ? 'Prnom requis (min 2).' : '';
    case 'lastName':
      return value.trim().length < 2 ? 'Nom requis (min 2).' : '';
    case 'email':
      return !RE_EMAIL.test(value) ? 'Adresse email invalide.' : '';
    case 'phone':
      return !value ? 'Le numro de tlphone est requis.' : !RE_PHONE.test(value) ? 'Le numro doit contenir uniquement des chiffres.' : '';
    case 'password':
      if (value.length < 8) return 'Minimum 8 caracteres.';
      if (!/[A-Z]/.test(value)) return 'Ajoutez au moins 1 majuscule.';
      if (!/[0-9]/.test(value)) return 'Ajoutez au moins 1 chiffre.';
      if (!/[^A-Za-z0-9]/.test(value)) return 'Ajoutez au moins 1 caractere special.';
      return '';
    case 'confirmPassword':
      return value !== formData.password ? 'Les mots de passe ne correspondent pas.' : '';
    case 'farmName':
      return value.trim().length < 2 ? 'Minimum 2 caracteres requis.' : '';
    case 'location':
      return '';
    case 'soilType':
      return !value ? 'Selectionnez un type de sol.' : '';
    case 'crops':
      return !Array.isArray(value) || value.length === 0 ? 'Choisissez au moins une culture.' : '';
    case 'totalSurface':
      if (!value || String(value).trim() === '') return 'Veuillez indiquer la surface.';
      if (isNaN(value) || parseFloat(value) <= 0) return 'Surface invalide (doit > 0).';
      return '';
    default:
      return '';
  }
};




