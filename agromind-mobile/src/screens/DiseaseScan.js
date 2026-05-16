/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\DiseaseScan.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Image, Alert, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { AlertCircle, Camera, CheckCircle2, Image as ImageIcon, RefreshCcw, Upload } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import api, { predictPlantDisease } from '../api/api';
import Card from '../components/Card';
import { COLORS } from '../utils/constants';

// JURY-FUNC: Orchestre la logique metier pour: to localized text.
function toLocalizedText(value) {
  if (!value) return '--';
  if (typeof value === 'object') {
    return (
      value.fr ||
      value.en ||
      value.ar ||
      Object.values(value).find((item) => typeof item === 'string') ||
      '--'
    );
  }
  return String(value);
}

// JURY-FUNC: Transforme/formate les donnees pour: normalize confidence.
function normalizeConfidence(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

const UNKNOWN_KEYS = new Set([
  'unknown',
  'inconnu',
  'unknown_non_leaf',
  'non_leaf',
  'not_leaf',
  'no_leaf',
  'pas_feuille',
  'hors_domaine',
  'background',
]);

// JURY-FUNC: Transforme/formate les donnees pour: normalize disease key.
function normalizeDiseaseKey(value) {
  return String(value || '').trim().toLowerCase().replace(/[-\s]+/g, '_');
}

// JURY-FUNC: Transforme/formate les donnees pour: human date.
function formatDateTime(value) {
  if (!value) return '--';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('fr-FR');
}

// JURY-FUNC: Transforme/formate les donnees pour: build scan verdict.
function buildScanVerdict(prediction, diseaseName, confidence) {
  const verdictFromApi = String(prediction?.verdict || '').trim();
  const canSaveFromApi = prediction?.can_save;
  const messageFromApi = String(prediction?.message || '').trim();
  if (verdictFromApi) {
    const defaultCanSaveFromVerdict = verdictFromApi === 'probable' || verdictFromApi === 'a_verifier';
    return {
      verdict: verdictFromApi,
      canSave: typeof canSaveFromApi === 'boolean' ? canSaveFromApi : defaultCanSaveFromVerdict,
      message:
        messageFromApi ||
        (verdictFromApi === 'probable'
          ? 'Diagnostic probable.'
          : verdictFromApi === 'a_verifier'
            ? 'Diagnostic moyen: verifier visuellement avant action.'
            : 'Diagnostic non concluant.'),
    };
  }

  const key = normalizeDiseaseKey(prediction?.disease_key || diseaseName);
  if (UNKNOWN_KEYS.has(key)) {
    return {
      verdict: 'non_concluant',
      canSave: false,
      message: 'Image non valide: aucune feuille exploitable detectee.',
    };
  }

  return {
    verdict: 'non_concluant',
    canSave: false,
    message: 'Diagnostic non concluant: verdict backend indisponible.',
  };
}

// JURY-FUNC: Orchestre la logique metier pour: disease scan.
export default function DiseaseScan() {
  const { user } = useAuth();
  const [zones, setZones] = useState([]);
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [scanHistory, setScanHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [predicting, setPredicting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [result, setResult] = useState(null);

  const loadZones = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await api.get(`/api/zones/user/${user.id}`);
      const list = Array.isArray(res?.data) ? res.data : [];
      const sorted = [...list].sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || '')));
      setZones(sorted);
      if (!selectedZoneId && sorted[0]?.id) {
        setSelectedZoneId(String(sorted[0].id));
      }
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || 'Impossible de charger les zones.');
    }
  }, [selectedZoneId, user?.id]);

  useEffect(() => {
    loadZones();
  }, [loadZones]);

  const loadScanHistory = useCallback(async () => {
    try {
      setHistoryLoading(true);
      const params = { limit: 8 };
      if (selectedZoneId) {
        params.zone_id = Number(selectedZoneId);
      } else if (user?.farmId) {
        params.farm_id = Number(user.farmId);
      }
      const res = await api.get('/api/disease-scans/history', { params });
      setScanHistory(Array.isArray(res?.data) ? res.data : []);
    } catch (e) {
      setScanHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [selectedZoneId, user?.farmId]);

  useEffect(() => {
    loadScanHistory();
  }, [loadScanHistory]);

  const selectedZone = useMemo(
    () => zones.find((zone) => String(zone.id) === String(selectedZoneId)) || null,
    [zones, selectedZoneId]
  );

  const farmId = useMemo(() => {
    return (
      user?.farmId ||
      user?.farm?.id ||
      selectedZone?.farm_id ||
      null
    );
  }, [selectedZone?.farm_id, user?.farm?.id, user?.farmId]);

  const clearState = useCallback(() => {
    setSelectedImage(null);
    setResult(null);
    setError('');
    setSuccess('');
  }, []);

  const handleDeniedPermission = useCallback((type, permissionResult) => {
    const isCamera = type === 'camera';
    const message = isCamera
      ? 'Permission camera refusee.'
      : 'Permission galerie refusee.';
    setError(message);

    if (permissionResult?.canAskAgain === false) {
      Alert.alert(
        'Permission bloquee',
        isCamera
          ? 'La camera est bloquee pour AgroMind. Ouvre les parametres du telephone pour l activer.'
          : 'La galerie est bloquee pour AgroMind. Ouvre les parametres du telephone pour l activer.',
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Ouvrir parametres',
            onPress: () => {
              Linking.openSettings().catch(() => {});
            },
          },
        ]
      );
    }
  }, []);

  const pickImage = useCallback(
    async (mode) => {
      try {
        setError('');
        setSuccess('');

        if (mode === 'camera') {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (perm.status !== 'granted') {
            handleDeniedPermission('camera', perm);
            return;
          }
        } else {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (perm.status !== 'granted') {
            handleDeniedPermission('gallery', perm);
            return;
          }
        }

        const picker =
          mode === 'camera'
            ? ImagePicker.launchCameraAsync
            : ImagePicker.launchImageLibraryAsync;
        const modernImageType =
          ImagePicker?.MediaType?.images || ImagePicker?.MediaType?.Images || null;

        const resultPicker = await picker({
          mediaTypes: modernImageType ? [modernImageType] : ImagePicker.MediaTypeOptions.Images,
          allowsEditing: true,
          quality: 0.8,
        });

        if (resultPicker.canceled || !resultPicker.assets?.[0]) return;

        setSelectedImage(resultPicker.assets[0]);
        setResult(null);
      } catch (e) {
        setError(e?.message || 'Impossible d ouvrir la photo.');
      }
    },
    [handleDeniedPermission]
  );

  const runPrediction = useCallback(async () => {
    if (!selectedImage?.uri) {
      setError('Choisis une image avant analyse.');
      return;
    }
    if (!selectedZoneId) {
      setError('Choisis une zone avant analyse.');
      return;
    }

    try {
      setPredicting(true);
      setError('');
      setSuccess('');
      const prediction = await predictPlantDisease(selectedImage, selectedZoneId);

      const diseaseName = toLocalizedText(prediction?.disease);
      const confidence = normalizeConfidence(prediction?.confidence);
      const description = toLocalizedText(prediction?.description);
      const treatment = toLocalizedText(prediction?.treatment);
      const uploadedImageUrl = String(prediction?.image_url || '').trim() || null;
      const uploadedImageName =
        String(prediction?.image_name || '').trim() ||
        selectedImage?.fileName ||
        selectedImage?.name ||
        'mobile_scan.jpg';
      const top3 = (Array.isArray(prediction?.top3) ? prediction.top3 : [])
        .map((item) => ({
          name: toLocalizedText(item?.name),
          confidence: normalizeConfidence(item?.confidence),
        }))
        .filter((item) => item.name && item.name !== '--');
      const verdictPayload = buildScanVerdict(prediction, diseaseName, confidence);
      const rawKey = normalizeDiseaseKey(prediction?.disease_key || diseaseName);
      const backendMessage = String(verdictPayload.message || '').toLowerCase();
      const looksNonLeaf =
        UNKNOWN_KEYS.has(rawKey) ||
        /pas une feuille|aucune feuille|photo invalide|image non valide: aucune feuille/.test(backendMessage);
      const strictAccept = (verdictPayload.verdict === 'probable' || verdictPayload.verdict === 'a_verifier') && !looksNonLeaf;
      const reliableDisease = strictAccept && verdictPayload.verdict === 'probable';
      const strictCanSave = strictAccept && verdictPayload.canSave === true;

      const forcedInvalidMessage = looksNonLeaf
        ? "Image non valide: aucune feuille exploitable detectee."
        : "Diagnostic non concluant. Reprends une photo nette de la feuille.";
      const uncertainMessage = `Confiance ${confidence}%. Diagnostic a verifier (non definitif).`;
      const displayDisease = reliableDisease
        ? diseaseName
        : looksNonLeaf
          ? 'Image non valide (pas une feuille)'
          : 'Diagnostic a verifier';
      const displayDescription = reliableDisease ? description : '--';
      const displayTreatment = reliableDisease
        ? treatment
        : looksNonLeaf
          ? "Photo invalide pour diagnostic. Cadre uniquement une feuille nette et proche."
          : "Resultat incertain. Reprends une photo tres proche (15-20 cm), feuille bien nette, fond neutre.";
      const uiVerdict = strictAccept
        ? (reliableDisease ? verdictPayload.verdict : 'a_verifier')
        : 'non_concluant';
      const uiMessage = strictAccept
        ? (reliableDisease ? verdictPayload.message : uncertainMessage)
        : forcedInvalidMessage;

      setResult({
        raw: prediction,
        disease: displayDisease,
        primaryGuess: diseaseName,
        isReliable: reliableDisease,
        confidence,
        description: displayDescription,
        treatment: displayTreatment,
        top3,
        verdict: uiVerdict,
        canSave: strictCanSave,
        verdictMessage: uiMessage,
        imageUrl: uploadedImageUrl,
        imageName: uploadedImageName,
      });
    } catch (e) {
      setError(e?.message || 'Analyse AI indisponible.');
    } finally {
      setPredicting(false);
    }
  }, [selectedImage, selectedZoneId, selectedZone]);

  const saveScan = useCallback(async () => {
    if (!result || !selectedZone) return;
    if (!result.canSave) {
      setError(result.verdictMessage || 'Diagnostic non concluant: enregistrement bloque.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      const payload = {
        farm_id: farmId ? Number(farmId) : undefined,
        zone_id: Number(selectedZone.id),
        image_url: result.imageUrl || null,
        image_name: result.imageName || selectedImage?.fileName || selectedImage?.name || 'mobile_scan.jpg',
        predicted_disease: result.isReliable ? result.disease : (result.primaryGuess || result.disease),
        confidence: result.confidence,
        top3: Array.isArray(result.top3)
          ? result.top3.slice(0, 3).map((item) => ({
              name: toLocalizedText(item?.name),
              confidence: normalizeConfidence(item?.confidence),
            }))
          : undefined,
        recommended_action: result.treatment && result.treatment !== '--' ? result.treatment : null,
        source: 'mobile_scan',
      };

      await api.post('/api/disease-scans/', payload);
      setSuccess('Diagnostic enregistre avec succes.');
      loadScanHistory();
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || 'Enregistrement du diagnostic impossible.');
    } finally {
      setSaving(false);
    }
  }, [farmId, loadScanHistory, result, selectedImage?.fileName, selectedImage?.name, selectedZone]);

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        <View className="mb-6">
          <Text className="text-smartGold text-[18px] font-black uppercase tracking-[4px] mb-1">Diagnostic foliaire</Text>
        </View>

        <Card className="p-4 mb-4">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-3">Zone concernee</Text>
          <View className="flex-row flex-wrap">
            {zones.map((zone) => {
              const active = String(zone.id) === String(selectedZoneId);
              return (
                <TouchableOpacity
                  key={zone.id}
                  onPress={() => setSelectedZoneId(String(zone.id))}
                  className={`px-3 py-2 rounded-full border mr-2 mb-2 ${active ? 'bg-smartGold/20 border-smartGold' : 'bg-smartCard border-smartCardBorder'}`}
                >
                  <Text className={`text-xs font-black ${active ? 'text-smartGold' : 'text-smartTextSub'}`}>{zone.name || `Zone ${zone.id}`}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {!zones.length ? <Text className="text-smartTextMuted text-xs">Aucune zone disponible.</Text> : null}
        </Card>

        <Card className="p-4 mb-4">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-3">Photo</Text>
          {selectedImage?.uri ? (
            <Image source={{ uri: selectedImage.uri }} style={{ width: '100%', height: 260, borderRadius: 16 }} resizeMode="cover" />
          ) : (
            <View className="h-[260px] rounded-2xl border border-smartCardBorder bg-smartCard/40 items-center justify-center">
              <ImageIcon size={38} color={COLORS.textMuted} />
              <Text className="text-smartTextMuted text-xs mt-2">Aucune image choisie</Text>
            </View>
          )}

          <View className="flex-row gap-2 mt-3">
            <TouchableOpacity onPress={() => pickImage('camera')} className="flex-1 py-3 rounded-2xl border border-smartCardBorder items-center flex-row justify-center">
              <Camera size={16} color={COLORS.gold} />
              <Text className="text-smartGold text-xs font-black uppercase tracking-wider ml-2">Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => pickImage('gallery')} className="flex-1 py-3 rounded-2xl border border-smartCardBorder items-center flex-row justify-center">
              <ImageIcon size={16} color={COLORS.gold} />
              <Text className="text-smartGold text-xs font-black uppercase tracking-wider ml-2">Galerie</Text>
            </TouchableOpacity>
          </View>

          <View className="flex-row gap-2 mt-2">
            <TouchableOpacity
              onPress={runPrediction}
              disabled={predicting || !selectedImage?.uri || !selectedZoneId}
              className={`flex-1 py-3 rounded-2xl border items-center flex-row justify-center ${predicting || !selectedImage?.uri || !selectedZoneId ? 'border-smartCardBorder bg-smartCard/40' : 'border-smartGold bg-smartGold/20'}`}
            >
              {predicting ? <ActivityIndicator color={COLORS.gold} /> : <Upload size={16} color={COLORS.gold} />}
              <Text className="text-smartGold text-xs font-black uppercase tracking-wider ml-2">{predicting ? 'Analyse...' : 'Analyser'}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={clearState} className="py-3 px-4 rounded-2xl border border-smartCardBorder items-center justify-center">
              <RefreshCcw size={16} color={COLORS.textSub} />
            </TouchableOpacity>
          </View>
        </Card>

        {error ? (
          <View className="bg-smartDangerDim border border-smartDangerBorder rounded-2xl p-3 mb-3 flex-row items-center">
            <AlertCircle size={15} color={COLORS.danger} />
            <Text className="text-smartDanger text-xs font-bold ml-2 flex-1">{error}</Text>
          </View>
        ) : null}

        {success ? (
          <View className="bg-smartGreenDim border border-smartGreenBorder rounded-2xl p-3 mb-3 flex-row items-center">
            <CheckCircle2 size={15} color={COLORS.green} />
            <Text className="text-smartGreen text-xs font-bold ml-2 flex-1">{success}</Text>
          </View>
        ) : null}

        {result ? (
          <Card className="p-4 mb-10">
            {(() => {
              const nonLeaf = /aucune feuille|image non valide|pas une feuille/i.test(String(result.verdictMessage || ''));
              return (
                <>
            <View className="flex-row justify-between items-start mb-3">
              <View className="flex-1 pr-3">
                <Text className="text-smartText font-black text-lg">
                  {nonLeaf ? 'Image non valide (pas une feuille)' : result.disease}
                </Text>
                <Text className="text-smartTextSub text-xs mt-1">Zone: {selectedZone?.name || '--'}</Text>
                {!nonLeaf && !result.isReliable && result.primaryGuess ? (
                  <Text className="text-smartWarn text-xs mt-1">Suspicion principale: {result.primaryGuess}</Text>
                ) : null}
              </View>
              <View className="px-3 py-1 rounded-full border border-smartGold bg-smartGold/20">
                <Text className="text-smartGold text-xs font-black">{nonLeaf ? '--' : `${result.confidence}%`}</Text>
              </View>
            </View>

            <View
              className={`mb-3 rounded-xl border p-2 ${
                result.verdict === 'probable'
                  ? 'border-smartGreenBorder bg-smartGreenDim'
                  : result.verdict === 'a_verifier'
                    ? 'border-smartWarnBorder bg-smartWarnDim'
                    : 'border-smartDangerBorder bg-smartDangerDim'
              }`}
            >
              <Text
                className={`text-xs font-black uppercase tracking-wide ${
                  result.verdict === 'probable'
                    ? 'text-smartGreen'
                    : result.verdict === 'a_verifier'
                      ? 'text-smartWarn'
                    : 'text-smartDanger'
                }`}
              >
                {result.verdict === 'probable' ? 'Probable' : result.verdict === 'a_verifier' ? 'A verifier' : 'Non concluant'}
              </Text>
              <Text className="text-smartTextSub text-xs mt-1">{result.verdictMessage}</Text>
            </View>

            {!nonLeaf ? (
              <>
            <View className="mb-3">
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-1">Description</Text>
              <Text className="text-smartText text-xs leading-5">{result.description || '--'}</Text>
            </View>

            <View className="mb-3">
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-1">Conseil</Text>
              <Text className="text-smartText text-xs leading-5">{result.treatment || '--'}</Text>
            </View>

            {!result.isReliable && Array.isArray(result.top3) && result.top3.length > 0 ? (
              <View className="mb-3 p-3 rounded-xl border border-smartCardBorder bg-smartCard/30">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2">3 hypotheses principales</Text>
                {result.top3.slice(0, 3).map((item, idx) => (
                  <Text key={`${item.name}-${idx}`} className="text-smartText text-xs mb-1">
                    {idx + 1}. {item.name} ({item.confidence}%)
                  </Text>
                ))}
              </View>
            ) : null}
              </>
            ) : (
              <View className="mb-3">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-1">Conseil</Text>
                <Text className="text-smartText text-xs leading-5">
                  Cadre une seule feuille, remplis au moins la moitie de l'image, lumiere naturelle, photo nette sans fond ordinateur/table.
                </Text>
              </View>
            )}

            <TouchableOpacity
              onPress={saveScan}
              disabled={saving || !result.canSave}
              className={`py-3 rounded-2xl border items-center flex-row justify-center ${
                saving || !result.canSave ? 'border-smartCardBorder bg-smartCard/40' : 'border-smartGreen bg-smartGreen/15'
              }`}
            >
              {saving ? <ActivityIndicator color={COLORS.green} /> : <CheckCircle2 size={16} color={COLORS.green} />}
              <Text className="text-smartGreen text-xs font-black uppercase tracking-wider ml-2">
                {saving ? 'Enregistrement...' : result.canSave ? 'Enregistrer le diagnostic' : 'Diagnostic non enregistrable'}
              </Text>
            </TouchableOpacity>
                </>
              );
            })()}
          </Card>
        ) : null}

        <Card className="p-4 mb-10">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px]">
              Historique diagnostics
            </Text>
            <TouchableOpacity onPress={loadScanHistory} className="px-3 py-1 rounded-xl border border-smartCardBorder">
              <Text className="text-smartTextSub text-[10px] font-black uppercase">Actualiser</Text>
            </TouchableOpacity>
          </View>

          {historyLoading ? (
            <View className="py-3 items-center">
              <ActivityIndicator color={COLORS.gold} />
            </View>
          ) : !scanHistory.length ? (
            <Text className="text-smartTextMuted text-xs">Aucun diagnostic enregistre pour cette zone.</Text>
          ) : (
            scanHistory.map((item) => (
              <View key={item.id} className="mb-2 p-3 rounded-xl border border-smartCardBorder bg-smartCard/30">
                <Text className="text-smartText text-xs font-black">
                  {item.predicted_disease || '--'} ({normalizeConfidence(item.confidence)}%)
                </Text>
                <Text className="text-smartTextSub text-[11px] mt-1">
                  Zone: {item.zone_name || `#${item.zone_id}`} | Date: {formatDateTime(item.created_at)}
                </Text>
              </View>
            ))
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}


