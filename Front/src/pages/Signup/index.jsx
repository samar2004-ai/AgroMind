/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import { useAuth } from '../../context/AuthContext';
import { SHARED_FORM_STYLES } from '../../utils/helpers';
import { API_URL } from '../../config/api';
import { CROPS_LIST, SOIL_TYPES } from './constants';
import { getPasswordStrength, validateField } from './helpers';

// JURY-FUNC: Orchestre la logique metier pour: field error.
const FieldError = ({ message }) => (message ? <div style={{ marginTop: 6, color: '#FCA5A5', fontSize: 12 }}>{message}</div> : null);

const SignupLocationPicker = ({ lat, lng, onPick }) => {
  const mapEvents = useMapEvents({
    click(event) {
      const nextLat = Number(event?.latlng?.lat?.toFixed(6));
      const nextLng = Number(event?.latlng?.lng?.toFixed(6));
      if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
        onPick(nextLat, nextLng);
      }
    },
  });
  void mapEvents;
  return lat != null && lng != null ? <Marker position={[lat, lng]} /> : null;
};

// JURY-FUNC: Transforme/formate les donnees pour: format area.
function formatArea(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return '--';
  if (amount < 1) {
    const squareMeters = Math.round(amount * 10000);
    return `${squareMeters} metre${squareMeters > 1 ? 's' : ''} carres`;
  }
  const rounded = Number(amount.toFixed(2));
  const display = Number.isInteger(rounded) ? String(rounded) : String(rounded);
  return `${display} hectare${rounded > 1 ? 's' : ''}`;
}

const toNumber = (value) => {
  const n = parseFloat(String(value || '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

const normalizeCultureValue = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

const toCultureLabel = (slug) =>
  String(slug || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

// JURY-FUNC: Orchestre la logique metier pour: signup.
export default function Signup() {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    countryCode: '+216',
    phone: '',
    password: '',
    confirmPassword: '',
    emailVerificationCode: '',
    farmName: '',
    totalSurface: '',
    location: '',
    locationName: '',
    gpsLat: null,
    gpsLng: null,
    locationSource: 'web_gps_confirmed',
    soilType: '',
    crops: [],
    numZones: 1,
    zones: [{ name: '', culture: '', surface: '' }],
    locationConfirmed: false,
  });
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [geoStatus, setGeoStatus] = useState('');
  const [globalCrops, setGlobalCrops] = useState(() => CROPS_LIST.map(normalizeCultureValue).filter(Boolean));
  const [loadingCrops, setLoadingCrops] = useState(false);
  const [culturesError, setCulturesError] = useState('');
  const [emailVerification, setEmailVerification] = useState({
    sent: false,
    verified: false,
    loading: false,
    message: '',
  });
  const { signup, checkPhone, checkEmail, sendSignupEmailCode, verifySignupEmail } = useAuth();
  const navigate = useNavigate();

  const resolveLocationLabel = async (lat, lng) => {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) return '';
      const data = await response.json();
      return String(data?.display_name || '').trim();
    } catch {
      return '';
    }
  };

  const errors = useMemo(
    () => {
      // Controle supplementaire sur le numero de telephone
      let phoneError = validateField('phone', formData.phone, formData);
      const phone = formData.phone;
      
      if (!phoneError && phone) {
        // Ne doit pas commencer par 0
        if (phone.startsWith('0')) {
          phoneError = 'Le numero Ne doit pas commencer par 0.';
        } else {
          // Longueur selon le pays (+216 : 8 chiffres, autres : 9 chiffres)
          const minLengths = { '+216': 8, '+33': 9, '+213': 9, '+212': 9 };
          const requiredLen = minLengths[formData.countryCode] || 8;
          if (phone.length !== requiredLen) {
            phoneError = `Format requis : ${formData.countryCode} puis ${requiredLen} chiffres.`;
          }
        }
      }
      // Peut ajouter d'autres Controles ici (ex : blacklist, API SIM, etc.)
      return {
        firstName: validateField('firstName', formData.firstName, formData),
        lastName: validateField('lastName', formData.lastName, formData),
        email: validateField('email', formData.email, formData),
        phone: phoneError,
        password: validateField('password', formData.password, formData),
        confirmPassword: validateField('confirmPassword', formData.confirmPassword, formData),
        farmName: validateField('farmName', formData.farmName, formData),
        totalSurface: validateField('totalSurface', formData.totalSurface, formData),
        location: validateField('location', formData.location, formData),
        soilType: validateField('soilType', formData.soilType, formData),
        crops: validateField('crops', formData.crops, formData),
      };
    },
    [formData]
  );

  const strength = getPasswordStrength(formData.password);
  const availableCrops = globalCrops;
  const isValid = Object.values(errors).every((value) => !value);

  useEffect(() => {
    let active = true;
    const loadCultures = async () => {
      setLoadingCrops(true);
      setCulturesError('');
      try {
        const response = await fetch(`${API_URL}/api/auth/system-cultures`);
        const payload = await response.json().catch(() => ({}));
        const values = Array.isArray(payload?.cultures) ? payload.cultures : [];
        const mapped = values
          .map((value) => normalizeCultureValue(value))
          .filter(Boolean);
        if (active && mapped.length) {
          setGlobalCrops(Array.from(new Set(mapped)));
          setFormData((current) => ({
            ...current,
            crops: current.crops.filter((crop) => mapped.includes(crop)),
          }));
        } else if (active && values.length === 0) {
          setCulturesError("Aucune culture n'est configuree cote admin.");
        }
      } catch {
        if (active) {
          setCulturesError('Impossible de charger la liste des cultures depuis le backend.');
        }
      } finally {
        if (active) setLoadingCrops(false);
      }
    };
    loadCultures();
    return () => {
      active = false;
    };
  }, []);

  // JURY-FUNC: Met a jour les donnees pour: set field.
  const setField = (name, value) => {
    setFormData((current) => ({
      ...current,
      [name]: value,
      ...(name === 'email' ? { emailVerificationCode: '' } : {}),
    }));
    if (name === 'email') {
      setEmailVerification({ sent: false, verified: false, loading: false, message: '' });
    }
    setTouched((current) => ({ ...current, [name]: true }));
  };

  // JURY-FUNC: Orchestre la logique metier pour: toggle crop.
  const toggleCrop = (crop) => {
    setField(
      'crops',
      formData.crops.includes(crop) ? formData.crops.filter((item) => item !== crop) : [...formData.crops, crop]
    );
  };

  // JURY-FUNC: Met a jour les donnees pour: set zone field.
  const setZoneField = (index, field, value) => {
    setFormData((prev) => {
      const newZones = [...prev.zones];
      newZones[index] = { ...newZones[index], [field]: value };
      return { ...prev, zones: newZones };
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: send signup email code.
  const handleSendEmailCode = async ({ goToEmailStep = false } = {}) => {
    const email = String(formData.email || '').trim();
    if (!email) {
      setApiError('Veuillez saisir votre email avant de demander le code.');
      return false;
    }

    setApiError('');
    setEmailVerification((current) => ({ ...current, loading: true, message: '' }));
    try {
      const result = await sendSignupEmailCode(email);
      if (result?.success) {
        if (result.verificationRequired === false) {
          setEmailVerification({
            sent: false,
            verified: true,
            loading: false,
            message: result.message || 'Verification email desactivee sur cet environnement.',
          });
          if (goToEmailStep) setStep(3);
          return true;
        }

        setEmailVerification({
          sent: true,
          verified: false,
          loading: false,
          message: result.message || 'Code envoye par email.',
        });
        if (goToEmailStep) setStep(2);
        return true;
      }

      setEmailVerification({ sent: false, verified: false, loading: false, message: '' });
      setApiError(result?.message || "Impossible d'envoyer le code email.");
      return false;
    } finally {
      setEmailVerification((current) => ({ ...current, loading: false }));
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: verify signup email code.
  const handleVerifyEmailCode = async () => {
    const email = String(formData.email || '').trim();
    const code = String(formData.emailVerificationCode || '').trim();
    if (!email || !code) {
      setApiError('Veuillez saisir email et code de verification.');
      return;
    }

    setApiError('');
    setEmailVerification((current) => ({ ...current, loading: true }));
    try {
      const result = await verifySignupEmail({ email, code });
      if (result?.success) {
        if (result.verificationRequired === false) {
          setEmailVerification({
            sent: false,
            verified: true,
            loading: false,
            message: result.message || 'Verification email desactivee sur cet environnement.',
          });
          setStep(3);
          return;
        }

        setEmailVerification({
          sent: true,
          verified: true,
          loading: false,
          message: result.message || 'Email verifie.',
        });
        setStep(3);
      } else {
        setEmailVerification((current) => ({ ...current, verified: false, message: '' }));
        setApiError(result?.message || 'Code email invalide ou expire.');
      }
    } finally {
      setEmailVerification((current) => ({ ...current, loading: false }));
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle next.
  const handleNext = async () => {
    setTouched((prev) => ({ ...prev, firstName: true, lastName: true, email: true, phone: true, password: true, confirmPassword: true }));
    
    if (!errors.firstName && !errors.lastName && !errors.email && !errors.phone && !errors.password && !errors.confirmPassword) {
      setLoading(true);
      setApiError('');
      
      try {
        // Parallel checks for performance
        const [emailExists, phoneExists] = await Promise.all([
          checkEmail(formData.email),
          checkPhone(formData.countryCode + formData.phone)
        ]);

        if (emailExists) {
          setApiError('Cette adresse email est deja utilisee.');
          setLoading(false);
          return;
        }

        if (phoneExists) {
          setApiError('Ce numero de telephone est deja utilise.');
          setLoading(false);
          return;
        }
      } catch (err) {
        setApiError('Erreur de verification des informations.');
        setLoading(false);
        return;
      }
      
      setLoading(false);
      await handleSendEmailCode({ goToEmailStep: true });
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle step2 next.
  const handleStep2Next = () => {
    setTouched((prev) => ({ ...prev, farmName: true, totalSurface: true, soilType: true, crops: true }));
    if (availableCrops.length === 0) {
      setApiError("La liste des cultures n'est pas disponible. Verifiez la configuration admin.");
      return;
    }
    if (formData.gpsLat == null || formData.gpsLng == null) {
      setApiError('Veuillez detecter et confirmer la position GPS de votre ferme avant de continuer.');
      return;
    }
    if (!formData.locationConfirmed) {
      setApiError('Veuillez valider l emplacement exact de votre ferme sur la mini-carte.');
      return;
    }
    if (!errors.farmName && !errors.totalSurface && !errors.soilType && !errors.crops) {
      // Automate zones based on selected crops
      const autoZones = formData.crops.map((crop, index) => ({
        name: `Zone ${String.fromCharCode(65 + index)}`, // Zone A, Zone B...
        culture: crop,
        surface: '',
      }));

      setFormData((prev) => ({
        ...prev,
        numZones: formData.crops.length,
        zones: autoZones,
      }));
      setStep(4);
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle submit.
  const handleSubmit = async (event) => {
    event.preventDefault();
    setTouched((prev) => ({ ...prev, farmName: true, totalSurface: true, soilType: true, crops: true }));
    setApiError('');
    if (!emailVerification.verified) {
      setApiError('Veuillez verifier votre email avant de finaliser l inscription.');
      setStep(2);
      return;
    }
    if (formData.gpsLat == null || formData.gpsLng == null) {
      setApiError('Localisation GPS requise. Clique sur "Detecter ma position actuelle".');
      return;
    }

    // Check if all zones are filled
    const zonesValid = formData.zones.every(z => z.name && z.culture && z.surface);
    if (!isValid || !zonesValid) {
      if (!zonesValid) setApiError('Veuillez remplir tous les champs de chaque zone.');
      return;
    }

    // Check if zones surface does not exceed total farm surface
    const sumZones = formData.zones.reduce((sum, z) => sum + toNumber(z.surface), 0);
    const totalSurface = toNumber(formData.totalSurface);

    if (sumZones - totalSurface > 0.01) {
      setApiError(
        `La somme des surfaces des zones (${formatArea(sumZones)}) ne doit pas depasser la surface totale de la ferme (${formatArea(totalSurface)}).`
      );
      return;
    }

    setLoading(true);
    // Concatene le prefixe au numero de telephone pour l'envoi
    const dataToSend = {
      ...formData,
      phone: formData.countryCode + formData.phone.replace(/^\+/, ''),
      location: formData.locationName || formData.location || null,
      gpsLat: formData.gpsLat ?? null,
      gpsLng: formData.gpsLng ?? null,
      locationSource: formData.gpsLat != null && formData.gpsLng != null ? 'web_gps_confirmed' : null,
      locationConfirmed: Boolean(formData.locationConfirmed),
    };
    const result = await signup(dataToSend);
    setLoading(false);

    if (!result.success) {
      setApiError(result.message || 'Inscription impossible.');
      return;
    }

    if (result.pending) {
      navigate('/login', {
        replace: true,
        state: {
          info: result.message || 'Demande envoyee. En attente de validation et installation par l administrateur.',
        },
      });
      return;
    }

    navigate('/');
  };

  return (
    <div className="auth-page" style={{ 
      height: '100vh', 
      width: '100%', 
      position: 'relative', 
      background: `url(${process.env.PUBLIC_URL}/smartfarm-bg.png) center/cover no-repeat`,
      fontFamily: "'DM Sans', sans-serif", 
      overflow: 'hidden' 
    }}>
      <style>{SHARED_FORM_STYLES}</style>

      {/* Logos de fond supprimes */}
      
      <div className="auth-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(400px, 680px)', height: '100%', position: 'relative', zIndex: 1 }}>

        <section className="auth-hero" style={{ position: 'relative', padding: '72px 88px', display: 'flex', alignItems: 'center', background: 'linear-gradient(to right, rgba(2, 6, 4, 0.95) 0%, rgba(2, 6, 4, 0.4) 100%)' }}>
          <div style={{ position: 'relative', zIndex: 1, maxWidth: 560, marginTop: -40 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 64 }}>
              <div>
                <div style={{ fontSize: 28, fontWeight: 900, color: '#E8D080', letterSpacing: '-0.02em', lineHeight: 1.1 }}>AgroMind</div>
                <div style={{ fontSize: 10, color: '#C9A84C', fontWeight: 800, letterSpacing: '0.3em', textTransform: 'uppercase', opacity: 0.8, marginTop: 4 }}>Inscription</div>
              </div>
            </div>

            <h1 style={{ fontSize: 'clamp(40px, 5vw, 60px)', fontWeight: 950, color: '#E2EDE7', marginBottom: 24, lineHeight: 1.05, letterSpacing: '-0.03em' }}>
              Creez votre espace
              <br />
              <span style={{ background: 'linear-gradient(90deg, #C9A84C, #E8D080)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>pour piloter votre ferme</span>
            </h1>
            <p style={{ color: '#A3B8AD', fontSize: 18, maxWidth: 520, lineHeight: 1.6 }}>
              Configurez votre compte et vos secteurs dans une interface intelligente et premium.
            </p>
          </div>
        </section>

        <section className="auth-panel" style={{ 
          position: 'relative', 
          zIndex: 1, 
          padding: '48px 80px', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          background: 'rgba(3, 7, 5, 0.65)', 
          backdropFilter: 'blur(35px) brightness(0.8)',
          WebkitBackdropFilter: 'blur(35px) brightness(0.8)',
          boxShadow: '-15px 0 45px rgba(0,0,0,0.6)', 
          borderLeft: '1px solid rgba(255, 255, 255, 0.08)',
          overflowY: 'auto' 
        }}>
          <form className="auth-form" onSubmit={handleSubmit} style={{ width: '100%', maxWidth: 540 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 32 }}>
              <div style={{ flex: 1 }}>
                <div className="auth-form-title" style={{ fontSize: 24, fontWeight: 900, color: '#E8D080', letterSpacing: '-0.02em' }}>
                  {step === 1 ? 'Creer un compte' : step === 2 ? 'Confirmer l email' : step === 3 ? 'Configurer ma ferme' : 'Configurer mes secteurs'}
                </div>
                <div className="auth-form-subtitle" style={{ fontSize: 14, color: '#A3B8AD', marginTop: 4 }}>
                  {step === 1 ? 'Etape 1/4 : Informations utilisateur' : step === 2 ? 'Etape 2/4 : Verification email' : step === 3 ? 'Etape 3/4 : Details de la ferme' : 'Etape 4/4 : Configuration des zones'}
                </div>
              </div>
            </div>

          {apiError ? <div style={{ marginBottom: 12, color: '#FCA5A5', padding: 10, borderRadius: 10, background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.12)' }}>{apiError}</div> : null}

          {step === 1 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="signup-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Prenom</label>
                  <input className="lp-input" type="text" value={formData.firstName} placeholder="Prenom" onChange={(event) => setField('firstName', event.target.value)} style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }} />
                  <FieldError message={touched.firstName ? errors.firstName : ''} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Nom</label>
                  <input className="lp-input" type="text" value={formData.lastName} placeholder="Nom" onChange={(event) => setField('lastName', event.target.value)} style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }} />
                  <FieldError message={touched.lastName ? errors.lastName : ''} />
                </div>
              </div>

              {[
                ['phone', 'Telephone', 'tel', '12345678'],
                ['email', 'Adresse email', 'email', 'vous@email.com'],
              ].map(([name, label, type, placeholder]) => (
                <div key={name}>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{label}</label>
                  {name === 'phone' ? (
                    <div className="signup-phone-row" style={{ display: 'flex', gap: 10 }}>
                      <select 
                        value={formData.countryCode} 
                        onChange={(e) => setField('countryCode', e.target.value)}
                        style={{ 
                          width: '120px',
                          padding: '16px 12px', 
                          fontSize: 16, 
                          borderRadius: 14, 
                          background: 'rgba(2, 8, 4, 0.6)', 
                          backdropFilter: 'blur(10px)',
                          border: '1px solid rgba(201, 168, 76, 0.3)',
                          color: '#E8D080',
                          outline: 'none',
                          cursor: 'pointer',
                          fontWeight: '700'
                        }}
                      >
                        <option value="+216" style={{ background: '#030705', color: '#E8D080' }}>Tunisie +216</option>
                        <option value="+33" style={{ background: '#030705', color: '#E8D080' }}>France +33</option>
                        <option value="+213" style={{ background: '#030705', color: '#E8D080' }}>Algerie +213</option>
                        <option value="+212" style={{ background: '#030705', color: '#E8D080' }}>Maroc +212</option>
                      </select>
                      <input 
                        className="lp-input" 
                        type={type} 
                        value={formData[name].replace(/^\+216|^\+33|^\+213|^\+212/, '')} 
                        placeholder={placeholder} 
                        onChange={(event) => {
                          // Empeche la saisie du prefixe dans l'input
                          let val = event.target.value.replace(/^\+216|^\+33|^\+213|^\+212/, '');
                          // Optionnel : n'accepte que des chiffres
                          val = val.replace(/[^0-9]/g, '');
                          setField(name, val);
                        }} 
                        style={{ flex: 1, padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }} 
                      />

                    </div>
                  ) : (
                    <input className="lp-input" type={type} value={formData[name]} placeholder={placeholder} onChange={(event) => setField(name, event.target.value)} style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }} />
                  )}
                  <FieldError message={touched[name] ? errors[name] : ''} />
                </div>
              ))}

              <div>
                <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Mot de passe</label>
                <input className="lp-input" type="password" name="password" autoComplete="new-password" value={formData.password} placeholder="Mot de passe securise" onChange={(event) => setField('password', event.target.value)} style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }} />
                {formData.password ? (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ height: 6, borderRadius: 6, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: strength.width, background: strength.color, borderRadius: 6 }} />
                    </div>
                    <div style={{ fontSize: 12, color: strength.color, marginTop: 6, fontWeight: 600 }}>Force : {strength.level}</div>
                  </div>
                ) : null}
                <FieldError message={touched.password ? errors.password : ''} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Confirmation</label>
                <input className="lp-input" type="password" name="confirmPassword" autoComplete="new-password" value={formData.confirmPassword} placeholder="Confirmer le mot de passe" onChange={(event) => setField('confirmPassword', event.target.value)} style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }} />
                <FieldError message={touched.confirmPassword ? errors.confirmPassword : ''} />
              </div>

              <button className="lp-btn" type="button" onClick={handleNext} disabled={loading || emailVerification.loading} style={{ marginTop: 12, padding: '18px', fontSize: 16, fontWeight: 800 }}>
                <span style={{ position: 'relative', zIndex: 1 }}>{loading || emailVerification.loading ? 'Verification...' : 'Recevoir le code email ->'}</span>
              </button>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gap: 16 }}>
              <div style={{ background: 'rgba(201,168,76,0.06)', padding: '16px', borderRadius: 14, border: '1px solid rgba(201,168,76,0.14)' }}>
                <div style={{ fontSize: 14, color: '#E8D080', fontWeight: 800, marginBottom: 6 }}>Code de verification</div>
                <div style={{ fontSize: 12, color: '#A3B8AD', lineHeight: 1.5 }}>
                  Un code a ete envoye a {String(formData.email || '').trim()}. Entrez-le pour continuer la creation de la ferme.
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Code recu par email</label>
                <input
                  className="lp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={formData.emailVerificationCode}
                  placeholder="123456"
                  onChange={(event) => setField('emailVerificationCode', event.target.value.replace(/[^0-9]/g, ''))}
                  style={{ padding: '16px 20px', fontSize: 18, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)', letterSpacing: '0.16em' }}
                />
              </div>

              {emailVerification.message ? (
                <div style={{ color: emailVerification.verified ? '#86EFAC' : '#A3B8AD', fontSize: 12, fontWeight: 700 }}>
                  {emailVerification.message}
                </div>
              ) : null}

              <button
                className="lp-btn-secondary"
                type="button"
                onClick={() => handleSendEmailCode()}
                disabled={emailVerification.loading}
                style={{ justifyContent: 'center' }}
              >
                {emailVerification.loading ? 'Envoi...' : 'Renvoyer le code'}
              </button>

              <div className="signup-action-row" style={{ display: 'grid', gridTemplateColumns: 'min-content 1fr', gap: 16, marginTop: 12 }}>
                <button className="lp-btn-secondary" type="button" onClick={() => setStep(1)} style={{ width: 'auto', padding: '0 28px', borderRadius: 16, fontSize: 20 }}>
                  &larr;
                </button>
                <button className="lp-btn" type="button" onClick={handleVerifyEmailCode} disabled={emailVerification.loading} style={{ padding: '18px', fontSize: 16, fontWeight: 800 }}>
                  <span style={{ position: 'relative', zIndex: 1 }}>{emailVerification.loading ? 'Verification...' : 'Continuer vers la ferme ->'}</span>
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'grid', gap: 12 }}>
              {[
                ['farmName', 'Nom de la ferme', 'text', 'Ex : Ferme El Baraka'],
                ['totalSurface', 'Surface totale (hectares)', 'number', 'Ex : 5.5']
              ].map(([name, label, type, placeholder]) => (
                <div key={name}>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{label}</label>
                  <input className="lp-input" type={type} step={type === 'number' ? "0.01" : undefined} value={formData[name]} placeholder={placeholder} onChange={(event) => setField(name, event.target.value)} style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }} />
                  <FieldError message={touched[name] ? errors[name] : ''} />
                </div>
              ))}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Type de sol</label>
                  <select className="lp-select" value={formData.soilType} onChange={(event) => setField('soilType', event.target.value)} style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }}>
                    <option value="">Selectionner</option>
                    {SOIL_TYPES.map((soil) => <option key={soil} value={soil}>{soil}</option>)}
                  </select>
                  <FieldError message={touched.soilType ? errors.soilType : ''} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Cultures</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}>
                  {culturesError ? (
                    <div style={{ width: '100%', color: '#FBBF24', fontSize: 12, marginBottom: 4 }}>{culturesError}</div>
                  ) : null}
                  {loadingCrops ? (
                    <div style={{ color: '#A3B8AD', fontSize: 12 }}>Chargement des cultures...</div>
                  ) : availableCrops.length === 0 ? (
                    <div style={{ color: '#A3B8AD', fontSize: 12 }}>Aucune culture disponible.</div>
                  ) : availableCrops.map((crop) => {
                    const selected = formData.crops.includes(crop);
                    return (
                      <button
                        key={crop}
                        type="button"
                        onClick={() => toggleCrop(crop)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: 20,
                          border: `1px solid ${selected ? '#C9A84C' : 'rgba(52,211,153,0.18)'}`,
                          background: selected ? 'rgba(201,168,76,0.14)' : 'rgba(255,255,255,0.03)',
                          color: selected ? '#C9A84C' : '#688274',
                          cursor: 'pointer',
                        }}
                      >
                        {toCultureLabel(crop)}
                      </button>
                    );
                  })}
                </div>
                <FieldError message={touched.crops ? errors.crops : ''} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#E8D080', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  Localisation initiale
                </label>
                <button
                  type="button"
                  className="lp-btn-secondary"
                  onClick={() => {
                    if (!navigator.geolocation) {
                      setGeoStatus('Geolocalisation non supportee sur cet appareil.');
                      return;
                    }
                    setGeoStatus('Detection en cours...');
                    navigator.geolocation.getCurrentPosition(
                      async (pos) => {
                        const lat = Number(pos.coords.latitude.toFixed(6));
                        const lng = Number(pos.coords.longitude.toFixed(6));
                        const locationLabel = await resolveLocationLabel(lat, lng);
                        setFormData((prev) => ({
                          ...prev,
                          gpsLat: lat,
                          gpsLng: lng,
                          location: locationLabel || prev.location,
                          locationName: locationLabel || prev.locationName,
                          locationConfirmed: false,
                        }));
                        setGeoStatus(`Position detectee: ${lat}, ${lng} (precision ~${Math.round(pos.coords.accuracy || 0)}m)`);
                      },
                      (err) => {
                        setGeoStatus(`Echec geolocalisation: ${err.message}`);
                      },
                      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
                    );
                  }}
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  Detecter ma position actuelle
                </button>
                <div style={{ marginTop: 8, fontSize: 12, color: '#A3B8AD' }}>
                  {geoStatus || 'Veuillez confirmer l emplacement de votre ferme.'}
                </div>
                {formData.gpsLat != null && formData.gpsLng != null ? (
                  <div style={{ marginTop: 10, border: '1px solid rgba(201, 168, 76, 0.3)', borderRadius: 12, overflow: 'hidden' }}>
                    <MapContainer center={[formData.gpsLat, formData.gpsLng]} zoom={15} style={{ height: 200, width: '100%' }} scrollWheelZoom>
                      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="OpenStreetMap" />
                      <SignupLocationPicker
                        lat={formData.gpsLat}
                        lng={formData.gpsLng}
                        onPick={(lat, lng) => {
                          setFormData((prev) => ({ ...prev, gpsLat: lat, gpsLng: lng, locationConfirmed: false }));
                          setGeoStatus(`Position ajustee sur carte: ${lat}, ${lng}`);
                        }}
                      />
                    </MapContainer>
                    <div style={{ padding: 10, background: 'rgba(0,0,0,0.25)', borderTop: '1px solid rgba(201, 168, 76, 0.2)' }}>
                      <div style={{ fontSize: 12, color: '#A3B8AD', marginBottom: 8 }}>
                        Cliquez sur la carte pour ajuster le pin, puis confirmez.
                      </div>
                      <button
                        type="button"
                        className="lp-btn-secondary"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, locationConfirmed: true }));
                          setGeoStatus(`Emplacement confirme: ${Number(formData.gpsLat).toFixed(6)}, ${Number(formData.gpsLng).toFixed(6)}`);
                        }}
                        style={{ width: '100%', justifyContent: 'center' }}
                      >
                        {formData.locationConfirmed ? 'Emplacement confirme' : 'Valider cet emplacement exact'}
                      </button>
                    </div>
                    {formData.location ? (
                      <div style={{ padding: '8px 10px', borderTop: '1px solid rgba(201, 168, 76, 0.2)', fontSize: 11, color: '#A3B8AD' }}>
                        Adresse detectee: {formData.location}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="signup-action-row" style={{ display: 'grid', gridTemplateColumns: 'min-content 1fr', gap: 16, marginTop: 12 }}>
                <button className="lp-btn-secondary" type="button" onClick={() => setStep(2)} style={{ width: 'auto', padding: '0 28px', borderRadius: 16, fontSize: 20 }}>
                  &larr;
                </button>
                <button className="lp-btn" type="button" onClick={handleStep2Next} style={{ padding: '18px', fontSize: 16, fontWeight: 800 }}>
                  <span style={{ position: 'relative', zIndex: 1 }}>Suivant: Configurer mes Zones &rarr;</span>
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div style={{ display: 'grid', gap: 16 }}>
              <div style={{ background: 'rgba(201,168,76,0.06)', padding: '12px 16px', borderRadius: 12, border: '1px solid rgba(201,168,76,0.12)', marginBottom: 4 }}>
                <div style={{ fontSize: 13, color: '#E8D080', fontWeight: 600 }}>Configuration Automatique</div>
                <div style={{ fontSize: 11, color: '#6B8978', marginTop: 2 }}>
                  Nous avons cree {formData.numZones} zone{formData.numZones > 1 ? 's' : ''} basee{formData.numZones > 1 ? 's' : ''} sur vos cultures.
                </div>
              </div>

              <div className="signup-zones-list" style={{ maxHeight: '420px', overflowY: 'auto', paddingRight: '8px', display: 'grid', gap: 16 }}>
                {formData.zones.map((zone, index) => (
                  <div key={index} style={{ padding: '16px', borderRadius: '12px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(201,168,76,0.1)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#C9A84C', textTransform: 'uppercase' }}>{zone.name}</div>
                      <div style={{ fontSize: 11, background: 'rgba(52,211,153,0.1)', color: '#34D399', padding: '2px 8px', borderRadius: 10 }}>{toCultureLabel(zone.culture)}</div>
                    </div>
                    <div style={{ display: 'grid', gap: 12 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 11, color: '#5A8070', marginBottom: 6 }}>Surface du secteur (hectares)</label>
                        <input 
                          className="lp-input" 
                          type="number"
                          step="0.1"
                          value={zone.surface}
                          placeholder="Indiquez la surface"
                          onChange={(e) => setZoneField(index, 'surface', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="signup-action-row" style={{ display: 'grid', gridTemplateColumns: 'min-content 1fr', gap: 16, marginTop: 12 }}>
                <button className="lp-btn-secondary" type="button" onClick={() => setStep(3)} style={{ width: 'auto', padding: '0 28px', borderRadius: 16, fontSize: 20 }}>
                  &larr;
                </button>
                <button className="lp-btn" type="submit" disabled={loading} style={{ padding: '18px', fontSize: 16, fontWeight: 800 }}>
                  <span style={{ position: 'relative', zIndex: 1 }}>{loading ? 'Creation en cours...' : 'Finaliser & Creer mon compte'}</span>
                </button>
              </div>
            </div>
          )}

          <div style={{ marginTop: 32, textAlign: 'center' }}>
            <span style={{ fontSize: 16, color: '#6B8978' }}>Vous avez deja un compte ? </span>
            <Link to="/login" style={{ fontSize: 16, color: '#E8D080', fontWeight: 800 }}>Connectez-vous</Link>
          </div>
        </form>
      </section>
    </div>
  </div>
);
}




