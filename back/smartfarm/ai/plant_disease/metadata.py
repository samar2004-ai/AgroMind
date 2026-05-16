from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ClassMeta:
    name_fr: str
    name_en: str
    description_fr: str
    description_en: str
    treatment_fr: str
    treatment_en: str


# Crop-to-folder prefixes in PlantVillage.
CROP_PREFIXES: dict[str, tuple[str, ...]] = {
    "tomato": ("Tomato___",),
    "potato": ("Potato___",),
    "grape": ("Grape___",),
    "pepper": ("Pepper,_bell___",),
    "apple": ("Apple___",),
    # Included for clarity; this class family is absent in PlantVillage default set.
    "olive": ("Olive___",),
}


CLASS_METADATA: dict[str, ClassMeta] = {
    "Olive___Aculus_olearius": ClassMeta(
        name_fr="Olivier - Aculus olearius",
        name_en="Olive - Aculus olearius",
        description_fr="Symptomes compatibles avec une attaque d'acariens sur feuille d'olivier.",
        description_en="Symptoms compatible with mite damage on olive leaf.",
        treatment_fr="Verifier visuellement le revers des feuilles, assainir la parcelle et appliquer un traitement anti-acariens adapte.",
        treatment_en="Inspect leaf underside, sanitize plot and apply suitable mite-control treatment.",
    ),
    "Olive___Peacock_spot": ClassMeta(
        name_fr="Olivier - Oeil de paon",
        name_en="Olive - Peacock spot",
        description_fr="Taches rondes sombres typiques de l'oeil de paon sur feuilles d'olivier.",
        description_en="Dark circular lesions typical of peacock spot on olive leaves.",
        treatment_fr="Retirer les feuilles fortement atteintes et appliquer un traitement fongique cuprique selon recommandations locales.",
        treatment_en="Remove heavily affected leaves and apply copper-based fungicide according to local guidance.",
    ),
    "Olive___healthy": ClassMeta(
        name_fr="Olivier sain",
        name_en="Olive healthy",
        description_fr="Feuille d'olivier saine sans symptomes majeurs.",
        description_en="Healthy olive leaf without major symptoms.",
        treatment_fr="Continuer la surveillance normale.",
        treatment_en="Continue regular monitoring.",
    ),

    "Apple___Apple_scab": ClassMeta(
        name_fr="Pommier - Tavelure",
        name_en="Apple - Scab",
        description_fr="Taches olive-brun sur feuilles et fruits du pommier.",
        description_en="Olive-brown lesions on apple leaves and fruits.",
        treatment_fr="Retirer les feuilles tombees. Appliquer un fongicide preventif.",
        treatment_en="Remove fallen leaves. Apply preventive fungicide.",
    ),
    "Apple___Black_rot": ClassMeta(
        name_fr="Pommier - Pourriture noire",
        name_en="Apple - Black rot",
        description_fr="Taches noires et necroses sur feuilles/fruits.",
        description_en="Black lesions and necrosis on leaves/fruits.",
        treatment_fr="Tailler les parties infectees et traiter avec un fongicide adapte.",
        treatment_en="Prune infected parts and use a suitable fungicide.",
    ),
    "Apple___Cedar_apple_rust": ClassMeta(
        name_fr="Pommier - Rouille du cedre",
        name_en="Apple - Cedar rust",
        description_fr="Taches orange-jaunes sur les feuilles du pommier.",
        description_en="Orange-yellow spots on apple leaves.",
        treatment_fr="Eliminer les sources proches et appliquer un traitement preventif.",
        treatment_en="Remove nearby sources and apply preventive treatment.",
    ),
    "Apple___healthy": ClassMeta(
        name_fr="Pommier sain",
        name_en="Apple healthy",
        description_fr="Feuille saine sans symptomes majeurs.",
        description_en="Healthy leaf with no major symptoms.",
        treatment_fr="Continuer la surveillance normale.",
        treatment_en="Continue regular monitoring.",
    ),
    "Grape___Black_rot": ClassMeta(
        name_fr="Vigne - Black rot",
        name_en="Grape - Black rot",
        description_fr="Taches brunes/noires et dessechement des feuilles.",
        description_en="Brown/black spots and leaf drying.",
        treatment_fr="Retirer les parties touchees et appliquer un traitement fongique.",
        treatment_en="Remove affected parts and apply fungicide.",
    ),
    "Grape___Esca_(Black_Measles)": ClassMeta(
        name_fr="Vigne - Esca",
        name_en="Grape - Esca",
        description_fr="Symptomes de marbrures et necroses sur la feuille.",
        description_en="Leaf marbling and necrosis symptoms.",
        treatment_fr="Assainir la parcelle et supprimer les ceps tres atteints.",
        treatment_en="Sanitize plot and remove severely infected vines.",
    ),
    "Grape___Leaf_blight_(Isariopsis_Leaf_Spot)": ClassMeta(
        name_fr="Vigne - Brulure foliaire",
        name_en="Grape - Leaf blight",
        description_fr="Taches angulaires qui evoluent vers une necrose.",
        description_en="Angular spots progressing to necrosis.",
        treatment_fr="Ameliorer l'aeration et appliquer un fongicide.",
        treatment_en="Improve aeration and apply fungicide.",
    ),
    "Grape___healthy": ClassMeta(
        name_fr="Vigne saine",
        name_en="Grape healthy",
        description_fr="Feuille de vigne saine.",
        description_en="Healthy grape leaf.",
        treatment_fr="Continuer la surveillance normale.",
        treatment_en="Continue regular monitoring.",
    ),
    "Pepper,_bell___Bacterial_spot": ClassMeta(
        name_fr="Poivron - Tache bacterienne",
        name_en="Pepper - Bacterial spot",
        description_fr="Petites taches foncees sur feuilles de poivron.",
        description_en="Small dark lesions on pepper leaves.",
        treatment_fr="Retirer les feuilles atteintes et utiliser un traitement cuivre.",
        treatment_en="Remove affected leaves and use copper-based treatment.",
    ),
    "Pepper,_bell___healthy": ClassMeta(
        name_fr="Poivron sain",
        name_en="Pepper healthy",
        description_fr="Feuille de poivron sans symptomes majeurs.",
        description_en="Healthy pepper leaf without major symptoms.",
        treatment_fr="Continuer la surveillance normale.",
        treatment_en="Continue regular monitoring.",
    ),
    "Potato___Early_blight": ClassMeta(
        name_fr="Pomme de terre - Mildiou precoce",
        name_en="Potato - Early blight",
        description_fr="Taches concentriques brunes sur feuilles.",
        description_en="Brown concentric lesions on leaves.",
        treatment_fr="Retirer les feuilles atteintes et appliquer un fongicide.",
        treatment_en="Remove infected leaves and apply fungicide.",
    ),
    "Potato___Late_blight": ClassMeta(
        name_fr="Pomme de terre - Mildiou tardif",
        name_en="Potato - Late blight",
        description_fr="Taches humides evoluant rapidement.",
        description_en="Water-soaked lesions that spread quickly.",
        treatment_fr="Intervenir rapidement avec un traitement adapte.",
        treatment_en="Apply suitable treatment quickly.",
    ),
    "Potato___healthy": ClassMeta(
        name_fr="Pomme de terre saine",
        name_en="Potato healthy",
        description_fr="Feuille saine sans symptomes.",
        description_en="Healthy leaf without symptoms.",
        treatment_fr="Continuer la surveillance normale.",
        treatment_en="Continue regular monitoring.",
    ),
    "Tomato___Bacterial_spot": ClassMeta(
        name_fr="Tomate - Tache bacterienne",
        name_en="Tomato - Bacterial spot",
        description_fr="Petites taches sombres sur feuille de tomate.",
        description_en="Small dark spots on tomato leaves.",
        treatment_fr="Retirer les feuilles atteintes et traiter preventivement.",
        treatment_en="Remove infected leaves and apply preventive treatment.",
    ),
    "Tomato___Early_blight": ClassMeta(
        name_fr="Tomate - Mildiou precoce",
        name_en="Tomato - Early blight",
        description_fr="Taches cibles sur feuilles plus agees.",
        description_en="Target-like spots on older leaves.",
        treatment_fr="Supprimer les feuilles infectees et traiter avec un fongicide.",
        treatment_en="Remove infected leaves and apply fungicide.",
    ),
    "Tomato___Late_blight": ClassMeta(
        name_fr="Tomate - Mildiou tardif",
        name_en="Tomato - Late blight",
        description_fr="Taches foncees humides a progression rapide.",
        description_en="Dark wet lesions with rapid spread.",
        treatment_fr="Traitement rapide et retrait des plants fortement touches.",
        treatment_en="Fast treatment and remove highly infected plants.",
    ),
    "Tomato___Leaf_Mold": ClassMeta(
        name_fr="Tomate - Moisissure des feuilles",
        name_en="Tomato - Leaf mold",
        description_fr="Moisissure sur face inferieure et jaunissement.",
        description_en="Leaf mold with yellowing symptoms.",
        treatment_fr="Reduire humidite et ameliorer ventilation.",
        treatment_en="Reduce humidity and improve airflow.",
    ),
    "Tomato___Septoria_leaf_spot": ClassMeta(
        name_fr="Tomate - Septoriose",
        name_en="Tomato - Septoria leaf spot",
        description_fr="Nombreuses petites taches brunes circulaires.",
        description_en="Many small circular brown lesions.",
        treatment_fr="Retirer les feuilles basses et traiter au besoin.",
        treatment_en="Remove lower leaves and apply treatment if needed.",
    ),
    "Tomato___Spider_mites Two-spotted_spider_mite": ClassMeta(
        name_fr="Tomate - Acariens",
        name_en="Tomato - Spider mites",
        description_fr="Points jaunes et affaiblissement de la feuille.",
        description_en="Yellow stippling and stressed leaf tissue.",
        treatment_fr="Ameliorer humidite locale et appliquer traitement anti-acariens.",
        treatment_en="Improve local humidity and apply mite control treatment.",
    ),
    "Tomato___Target_Spot": ClassMeta(
        name_fr="Tomate - Tache cible",
        name_en="Tomato - Target spot",
        description_fr="Taches avec anneaux concentriques sur feuilles.",
        description_en="Lesions with concentric rings on leaves.",
        treatment_fr="Retirer les feuilles atteintes et traiter rapidement.",
        treatment_en="Remove affected leaves and treat quickly.",
    ),
    "Tomato___Tomato_Yellow_Leaf_Curl_Virus": ClassMeta(
        name_fr="Tomate - Virus enroulement jaune",
        name_en="Tomato - Yellow leaf curl virus",
        description_fr="Feuilles jaunes, enroulees et croissance reduite.",
        description_en="Yellow curled leaves and reduced growth.",
        treatment_fr="Controler insectes vecteurs et isoler les plants touches.",
        treatment_en="Control vector insects and isolate infected plants.",
    ),
    "Tomato___Tomato_mosaic_virus": ClassMeta(
        name_fr="Tomate - Virus mosaique",
        name_en="Tomato - Mosaic virus",
        description_fr="Motifs mosaiques clairs/fonces sur les feuilles.",
        description_en="Light/dark mosaic patterns on leaves.",
        treatment_fr="Retirer les plants atteints et desinfecter les outils.",
        treatment_en="Remove infected plants and disinfect tools.",
    ),
    "Tomato___healthy": ClassMeta(
        name_fr="Tomate saine",
        name_en="Tomato healthy",
        description_fr="Feuille de tomate saine.",
        description_en="Healthy tomato leaf.",
        treatment_fr="Continuer la surveillance normale.",
        treatment_en="Continue regular monitoring.",
    ),
}


def normalize_label_name(raw_class_name: str) -> str:
    return raw_class_name.replace("___", " - ").replace("_", " ").strip()
