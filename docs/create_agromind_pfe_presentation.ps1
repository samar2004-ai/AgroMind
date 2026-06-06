$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$outPath = Join-Path $PSScriptRoot "AgroMind_PFE_Presentation_v2_light.pptx"

function RgbInt([int]$r, [int]$g, [int]$b) {
    return $r + ($g * 256) + ($b * 65536)
}

$colors = @{
    Background = RgbInt 247 250 246
    Dark       = RgbInt 20 55 40
    Green      = RgbInt 42 125 86
    Green2     = RgbInt 75 154 109
    SoftGreen  = RgbInt 220 239 229
    SoftMint   = RgbInt 237 248 241
    Gold       = RgbInt 201 168 75
    PaleGold   = RgbInt 250 244 220
    Gray       = RgbInt 101 116 111
    LightGray  = RgbInt 231 236 232
    Red        = RgbInt 200 74 66
    Blue       = RgbInt 69 121 174
    White      = RgbInt 255 255 255
    Black      = RgbInt 0 0 0
}

$assets = @{
    Hero       = Join-Path $root "Front\public\smartfarm-bg.png"
    UseCase    = Join-Path $root "docs\usecase_global_final_simplifie.png"
    Confusion  = Join-Path $root "back\smartfarm\docs\images\figure_confusion_matrix_health_rf_realistic.png"
    Logo       = Join-Path $root "agromind-mobile\assets\icon.png"
    LogoMark   = Join-Path $root "docs\logos\agromind_leaf_gold_transparent.png"
    LeafSpot   = Join-Path $root "back\smartfarm\uploads\disease_scans\scan_20260522_235508_93b76b10c0cd.jpg"
    LeafPowder = Join-Path $root "back\smartfarm\uploads\disease_scans\scan_20260514_213619_673f8efec739.jpg"
}

function Add-TextBox($slide, [string]$text, [double]$left, [double]$top, [double]$width, [double]$height, [double]$size, [int]$color, [bool]$bold = $false, [int]$align = 1) {
    $shape = $slide.Shapes.AddTextbox(1, $left, $top, $width, $height)
    $shape.TextFrame.MarginLeft = 4
    $shape.TextFrame.MarginRight = 4
    $shape.TextFrame.MarginTop = 2
    $shape.TextFrame.MarginBottom = 2
    $shape.TextFrame.WordWrap = -1
    $shape.TextFrame.TextRange.Text = $text
    $shape.TextFrame.TextRange.Font.Name = "Aptos"
    $shape.TextFrame.TextRange.Font.Size = $size
    $shape.TextFrame.TextRange.Font.Color.RGB = $color
    $shape.TextFrame.TextRange.Font.Bold = if ($bold) { -1 } else { 0 }
    $shape.TextFrame.TextRange.ParagraphFormat.Alignment = $align
    return $shape
}

function Add-Card($slide, [double]$left, [double]$top, [double]$width, [double]$height, [int]$fill, [int]$line, [double]$radiusType = 5) {
    $shape = $slide.Shapes.AddShape($radiusType, $left, $top, $width, $height)
    $shape.Fill.ForeColor.RGB = $fill
    $shape.Line.ForeColor.RGB = $line
    $shape.Line.Weight = 1
    return $shape
}

function Add-LineArrow($slide, [double]$x1, [double]$y1, [double]$x2, [double]$y2, [int]$color = $colors.Gold, [double]$weight = 2) {
    $line = $slide.Shapes.AddLine($x1, $y1, $x2, $y2)
    $line.Line.ForeColor.RGB = $color
    $line.Line.Weight = $weight
    $line.Line.EndArrowheadStyle = 3
    return $line
}

function Add-Animation($slide, $shape, [int]$effect = 10, [int]$trigger = 1) {
    try {
        $null = $slide.TimeLine.MainSequence.AddEffect($shape, $effect, 0, $trigger)
    } catch {
    }
}

function Add-PictureFit($slide, [string]$path, [double]$left, [double]$top, [double]$width, [double]$height) {
    if (-not (Test-Path -LiteralPath $path)) {
        $fallback = Add-Card $slide $left $top $width $height $colors.SoftGreen $colors.SoftGreen
        Add-TextBox $slide "Image indisponible" ($left + 20) ($top + ($height / 2) - 12) ($width - 40) 24 13 $colors.Gray $true 2 | Out-Null
        return $fallback
    }

    Add-Type -AssemblyName System.Drawing
    $img = [System.Drawing.Image]::FromFile($path)
    try {
        $ratio = $img.Width / $img.Height
    } finally {
        $img.Dispose()
    }
    $targetRatio = $width / $height
    if ($ratio -gt $targetRatio) {
        $picWidth = $width
        $picHeight = $width / $ratio
        $picLeft = $left
        $picTop = $top + (($height - $picHeight) / 2)
    } else {
        $picHeight = $height
        $picWidth = $height * $ratio
        $picLeft = $left + (($width - $picWidth) / 2)
        $picTop = $top
    }
    $pic = $slide.Shapes.AddPicture($path, $false, $true, $picLeft, $picTop, $picWidth, $picHeight)
    return $pic
}

function Add-PhotoCard($slide, [string]$path, [double]$left, [double]$top, [double]$width, [double]$height, [string]$caption = "") {
    $captionHeight = if ([string]::IsNullOrWhiteSpace($caption)) { 0 } else { 34 }
    $card = Add-Card $slide $left $top $width ($height + $captionHeight + 18) $colors.White $colors.SoftGreen
    try {
        $card.Shadow.Visible = -1
        $card.Shadow.Transparency = 0.82
        $card.Shadow.Blur = 6
        $card.Shadow.OffsetX = 1
        $card.Shadow.OffsetY = 2
    } catch {
    }
    Add-PictureFit $slide $path ($left + 10) ($top + 10) ($width - 20) $height | Out-Null
    if (-not [string]::IsNullOrWhiteSpace($caption)) {
        Add-TextBox $slide $caption ($left + 12) ($top + $height + 17) ($width - 24) 22 10.5 $colors.Dark $true 2 | Out-Null
    }
    Add-Animation $slide $card 10 1
    return $card
}

function Add-LightTag($slide, [string]$text, [double]$left, [double]$top, [double]$width = 110) {
    $tag = Add-Card $slide $left $top $width 30 $colors.SoftGreen $colors.SoftGreen
    Add-TextBox $slide $text ($left + 8) ($top + 7) ($width - 16) 16 10 $colors.Green $true 2 | Out-Null
    Add-Animation $slide $tag 10 1
    return $tag
}

function Add-Header($slide, [string]$title, [string]$subtitle, [int]$number, [int]$total) {
    $bg = $slide.Shapes.AddShape(1, 0, 0, 960, 540)
    $bg.Fill.ForeColor.RGB = $colors.Background
    $bg.Line.Visible = 0
    $bar = $slide.Shapes.AddShape(1, 0, 0, 960, 8)
    $bar.Fill.ForeColor.RGB = $colors.Green
    $bar.Line.Visible = 0
    Add-TextBox $slide ("{0:00}" -f $number) 42 28 50 22 12 $colors.Gold $true | Out-Null
    $titleShape = Add-TextBox $slide $title 42 52 670 42 27 $colors.Dark $true
    $subShape = Add-TextBox $slide $subtitle 45 101 700 26 13 $colors.Gray $false
    Add-TextBox $slide "AgroMind - PFE Smart Farming" 42 505 260 18 8 $colors.Gray $false | Out-Null
    Add-TextBox $slide ("Slide {0}/{1}" -f $number, $total) 845 505 75 18 8 $colors.Gray $false 3 | Out-Null
    Add-Animation $slide $titleShape 10 1
    Add-Animation $slide $subShape 10 1
}

function Add-Bullets($slide, [string[]]$bullets, [double]$left = 42, [double]$top = 154, [double]$width = 485, [double]$height = 250) {
    $card = Add-Card $slide $left $top $width $height $colors.White $colors.SoftGreen
    Add-Animation $slide $card 10 1
    $y = $top + 22
    foreach ($bullet in $bullets) {
        $dot = $slide.Shapes.AddShape(9, $left + 24, $y + 8, 8, 8)
        $dot.Fill.ForeColor.RGB = $colors.Gold
        $dot.Line.Visible = 0
        $txt = Add-TextBox $slide $bullet ($left + 46) $y ($width - 72) 36 15 $colors.Dark $false
        Add-Animation $slide $dot 10 1
        Add-Animation $slide $txt 10 1
        $y += 48
    }
}

function Add-Tag($slide, [string]$text, [double]$left, [double]$top, [double]$width = 130) {
    $tag = Add-Card $slide $left $top $width 30 $colors.PaleGold $colors.PaleGold
    Add-TextBox $slide $text ($left + 8) ($top + 7) ($width - 16) 16 10 $colors.Dark $true 2 | Out-Null
    Add-Animation $slide $tag 10 1
    return $tag
}

function Add-Kpi($slide, [string]$value, [string]$label, [double]$left, [double]$top, [double]$width = 145) {
    $card = Add-Card $slide $left $top $width 84 $colors.White $colors.SoftGreen
    Add-TextBox $slide $value ($left + 12) ($top + 15) ($width - 24) 28 22 $colors.Green $true 2 | Out-Null
    Add-TextBox $slide $label ($left + 12) ($top + 48) ($width - 24) 28 10 $colors.Gray $false 2 | Out-Null
    Add-Animation $slide $card 10 1
}

function Add-LabelCard($slide, [string]$title, [string]$body, [double]$left, [double]$top, [double]$width, [double]$height, [int]$fill = $colors.White) {
    $card = Add-Card $slide $left $top $width $height $fill $colors.SoftGreen
    Add-TextBox $slide $title ($left + 14) ($top + 12) ($width - 28) 24 14 $colors.Dark $true | Out-Null
    Add-TextBox $slide $body ($left + 14) ($top + 42) ($width - 28) ($height - 48) 10.5 $colors.Gray $false | Out-Null
    Add-Animation $slide $card 10 1
}

function Add-ArchitectureVisual($slide) {
    $items = @(
        @("ESP32", "Capteurs terrain", 585, 165),
        @("MQTT", "Broker Mosquitto", 585, 250),
        @("FastAPI", "API + logique metier", 585, 335),
        @("PostgreSQL", "Historique + etats", 760, 335),
        @("Web/Mobile", "Interface utilisateur", 760, 250)
    )
    foreach ($it in $items) {
        Add-LabelCard $slide $it[0] $it[1] $it[2] $it[3] 145 60
    }
    Add-LineArrow $slide 657 225 657 250 | Out-Null
    Add-LineArrow $slide 657 310 657 335 | Out-Null
    Add-LineArrow $slide 730 365 760 365 | Out-Null
    Add-LineArrow $slide 730 280 760 280 | Out-Null
}

function Add-PipelineVisual($slide) {
    $steps = @(
        @("Donnees", "Capteurs + images", 555),
        @("Pretraitement", "Validation + nettoyage", 655),
        @("Prediction", "RF / IF / MobileNetV2", 755),
        @("Decision", "Regles + criticite", 855)
    )
    foreach ($step in $steps) {
        Add-LabelCard $slide $step[0] $step[1] $step[2] 205 88 84 $colors.White
    }
    Add-LineArrow $slide 643 247 655 247 | Out-Null
    Add-LineArrow $slide 743 247 755 247 | Out-Null
    Add-LineArrow $slide 843 247 855 247 | Out-Null
    Add-Kpi $slide "99.72%" "RF test accuracy" 575 330 145
    Add-Kpi $slide "94.62%" "Top-1 foliaire" 735 330 145
}

function Add-WebMockup($slide, [double]$left, [double]$top) {
    $frame = Add-Card $slide $left $top 330 230 $colors.White $colors.LightGray 1
    $topbar = $slide.Shapes.AddShape(1, $left, $top, 330, 34)
    $topbar.Fill.ForeColor.RGB = $colors.Dark
    $topbar.Line.Visible = 0
    Add-TextBox $slide "Dashboard administrateur" ($left + 14) ($top + 9) 210 16 10 $colors.White $true | Out-Null
    Add-Kpi $slide "12" "Fermes" ($left + 18) ($top + 54) 88
    Add-Kpi $slide "3" "Alertes" ($left + 121) ($top + 54) 88
    Add-Kpi $slide "91%" "Sante" ($left + 224) ($top + 54) 88
    Add-Card $slide ($left + 18) ($top + 154) 294 54 $colors.SoftMint $colors.SoftGreen | Out-Null
    Add-TextBox $slide "Carte fermes + etat des noeuds" ($left + 36) ($top + 172) 250 22 12 $colors.Dark $true 2 | Out-Null
    Add-Animation $slide $frame 10 1
}

function Add-PhoneMockup($slide, [double]$left, [double]$top) {
    $phone = Add-Card $slide $left $top 165 265 $colors.Dark $colors.Dark
    $screen = Add-Card $slide ($left + 12) ($top + 18) 141 229 $colors.Background $colors.Background
    Add-TextBox $slide "AgroMind" ($left + 26) ($top + 35) 113 22 16 $colors.Green $true 2 | Out-Null
    Add-Card $slide ($left + 28) ($top + 75) 109 46 $colors.White $colors.SoftGreen | Out-Null
    Add-TextBox $slide "Zone A`r`nNormal" ($left + 38) ($top + 82) 90 36 12 $colors.Dark $true 2 | Out-Null
    Add-Card $slide ($left + 28) ($top + 134) 109 46 $colors.PaleGold $colors.PaleGold | Out-Null
    Add-TextBox $slide "Alerte`r`nSurveillance" ($left + 38) ($top + 141) 90 36 11 $colors.Dark $true 2 | Out-Null
    Add-Card $slide ($left + 28) ($top + 193) 109 35 $colors.SoftGreen $colors.SoftGreen | Out-Null
    Add-TextBox $slide "Scan foliaire" ($left + 40) ($top + 202) 85 16 10 $colors.Dark $true 2 | Out-Null
    Add-Animation $slide $phone 10 1
    Add-Animation $slide $screen 10 1
}

function Add-JsonVisual($slide) {
    $json = @"
{
  "device": { "id": "ESP32-F4-Z6", "zone_id": 6 },
  "soil": { "humidity": 41.2, "ec": 1.7 },
  "air": { "temperature": 29.1, "mq135_raw": 2300 },
  "light": { "lux": 12450 },
  "battery_percent": 69
}
"@
    Add-Card $slide 575 160 330 260 $colors.Dark $colors.Dark | Out-Null
    $box = Add-TextBox $slide $json 596 182 292 220 12 $colors.White $false
    $box.TextFrame.TextRange.Font.Name = "Consolas"
    Add-Tag $slide "JSON MQTT" 675 435 130 | Out-Null
}

$slides = @(
    @{
        Title = "AgroMind"
        Subtitle = "Plateforme intelligente pour l'agriculture connectee"
        Layout = "title"
        Notes = "Je presente AgroMind, une solution de smart farming qui relie terrain, backend, web, mobile et intelligence artificielle."
    },
    @{
        Title = "Plan de presentation"
        Subtitle = "Une soutenance organisee autour de la chaine complete"
        Bullets = @("Contexte, problematique et objectifs", "Architecture IoT et realisation technique", "Backend, interfaces web/mobile et intelligence artificielle", "Validation, resultats et perspectives")
        Visual = "agenda"
        Notes = "Cette presentation suit le meme fil logique que le rapport: besoin, conception, realisation et validation."
    },
    @{
        Title = "Contexte et problematique"
        Subtitle = "Le suivi agricole manuel reste lent et incomplet"
        Bullets = @("Les exploitations ont besoin d'une surveillance continue", "Les anomalies peuvent evoluer rapidement sur le terrain", "Les donnees brutes doivent etre transformees en actions utiles", "L'agriculteur a besoin d'une solution simple, mobile et exploitable")
        Visual = "problem"
        Notes = "Le projet repond au besoin de detecter plus tot les situations critiques et d'aider l'agriculteur a agir."
    },
    @{
        Title = "Objectifs du projet"
        Subtitle = "Construire une solution de bout en bout"
        Bullets = @("Collecter les mesures terrain avec un noeud ESP32", "Transmettre les donnees via MQTT", "Centraliser le traitement dans un backend FastAPI", "Afficher alertes, recommandations, rapports et diagnostic foliaire")
        Visual = "objectives"
        Notes = "L'objectif n'est pas seulement de mesurer, mais de construire toute la chaine d'aide a la decision."
    },
    @{
        Title = "Solution proposee"
        Subtitle = "AgroMind combine IoT, API, IA et interfaces utilisateur"
        Bullets = @("Noeuds IoT pour la collecte terrain", "Broker MQTT pour une communication legere", "Backend FastAPI pour la logique metier", "Applications web et mobile pour la supervision")
        Visual = "solution"
        Notes = "La solution est modulaire: chaque couche peut evoluer sans remettre en cause toute l'architecture."
    },
    @{
        Title = "Acteurs et cas d'utilisation"
        Subtitle = "Deux profils principaux: agriculteur et administrateur"
        Bullets = @("Agriculteur: consulter les donnees, alertes, rapports et scans", "Administrateur: valider les inscriptions et superviser les noeuds", "Le systeme gere automatiquement mesures, analyses et notifications", "Les cas d'utilisation structurent les parcours de l'application")
        Visual = "usecase"
        Notes = "Cette slide relie les besoins fonctionnels aux acteurs du systeme."
    },
    @{
        Title = "Architecture physique"
        Subtitle = "Des noeuds terrain connectes au serveur central"
        Bullets = @("Chaque noeud ESP32 collecte les donnees de sa zone", "La connexion passe par le reseau Wi-Fi local", "Les messages sont transmis au broker MQTT", "Le serveur central traite, stocke et expose les donnees")
        Visual = "architecture"
        Notes = "L'architecture physique montre comment les composants sont relies sur le terrain et cote serveur."
    },
    @{
        Title = "Flux de donnees"
        Subtitle = "Du capteur jusqu'au tableau de bord"
        Bullets = @("Collecte des mesures air, sol, lumiere et qualite d'air", "Publication MQTT sur un topic par noeud", "Ingestion backend, stockage PostgreSQL et analyse", "Consultation via API REST par web et mobile")
        Visual = "flow"
        Notes = "Le flux est continu: mesure, publication, traitement, stockage, affichage."
    },
    @{
        Title = "Noeud IoT ESP32"
        Subtitle = "Acquisition terrain et communication embarquee"
        Bullets = @("ESP32-WROOM-32 comme unite centrale", "DHT22, BH1750, MQ135 et capteur sol RS-485", "MAX485 pour l'interface avec le capteur de sol", "Alimentation terrain autonome avec suivi energetique prevu")
        Visual = "hardware"
        Notes = "Le noeud IoT represente le point d'entree de la chaine AgroMind."
    },
    @{
        Title = "Format MQTT"
        Subtitle = "Un message JSON clair et extensible"
        Bullets = @("Topic: smartfarm/{device_id}/sensors", "Donnees groupees par device, soil, air et light", "Horodatage pour l'historisation", "Indicateurs batterie pour diagnostiquer l'alimentation terrain")
        Visual = "json"
        Notes = "Le format JSON facilite le debug, l'integration backend et l'extension future."
    },
    @{
        Title = "Backend FastAPI"
        Subtitle = "Le coeur metier de la plateforme"
        Bullets = @("Routes REST pour auth, fermes, zones, noeuds et mesures", "Ingestion MQTT et auto-provisionnement des noeuds", "Analyse IA, alertes, recommandations et rapports", "JWT, roles, validation et journalisation")
        Visual = "backend"
        Notes = "FastAPI centralise la securite, la persistance et la logique metier."
    },
    @{
        Title = "Workflow d'inscription"
        Subtitle = "Controle administrateur avant activation"
        Bullets = @("Demande creee avec le statut pending_review", "Validation admin puis attente d'installation", "Activation apres reception des premieres donnees IoT", "Ce workflow evite les comptes actifs sans installation reelle")
        Visual = "registration"
        Notes = "Ce workflow montre la coherence entre inscription logicielle et installation materielle."
    },
    @{
        Title = "Interface web"
        Subtitle = "Supervision et administration"
        Bullets = @("Dashboard administrateur avec KPI et carte des fermes", "Gestion des inscriptions et demandes de service", "Supervision des noeuds en ligne/hors ligne", "Parametres systeme et options de securite")
        Visual = "web"
        Notes = "Le web sert surtout a l'administration et a la supervision globale."
    },
    @{
        Title = "Application mobile"
        Subtitle = "Outil terrain pour l'agriculteur"
        Bullets = @("Consultation rapide de l'etat de la ferme", "Alertes et recommandations depuis le telephone", "Diagnostic foliaire par photo avec retour immediat", "Rapports et historique accessibles sur mobile")
        Visual = "mobile"
        Notes = "L'application mobile rend AgroMind utilisable directement sur terrain."
    },
    @{
        Title = "Diagnostic foliaire par image"
        Subtitle = "Des photos terrain transformees en aide a la decision"
        Bullets = @("Capture de la feuille depuis l'application mobile", "Preparation de l'image avant inference", "Prediction MobileNetV2 avec seuil de confiance", "Retour: maladie probable, confiance et recommandation")
        Visual = "leafdiagnostic"
        Notes = "Cette slide rend la partie IA plus concrete avec des exemples de photos utilisees pour le diagnostic foliaire."
    },
    @{
        Title = "Pipeline IA"
        Subtitle = "Pretraitement, prediction et decision metier"
        Bullets = @("Validation des mesures et preparation des images", "RandomForest pour l'etat de zone", "IsolationForest pour les anomalies", "MobileNetV2 pour le diagnostic foliaire par photo")
        Visual = "pipeline"
        Notes = "La decision finale combine les sorties IA avec les regles agronomiques."
    },
    @{
        Title = "Resultats IA"
        Subtitle = "Des performances solides pour une phase prototype"
        Bullets = @("RandomForest: classification stable des etats de zones", "MobileNetV2: diagnostic foliaire avec top-1 et top-3", "Seuil de confiance pour limiter les diagnostics incertains", "Matrice de confusion pour analyser les erreurs")
        Visual = "metrics"
        Notes = "Les resultats montrent que le pipeline IA est fonctionnel et exploitable."
    },
    @{
        Title = "Risque incendie"
        Subtitle = "Alerte critique basee sur MQ135 et contexte ambiant"
        Bullets = @("Analyse des mesures MQ135, temperature et humidite", "Generation d'une alerte fire_risk en cas de criticite", "Notification rapide pour accelerer la reaction", "Validation par simulation de valeurs MQ135 elevees")
        Visual = "fire"
        Notes = "Cette fonction valorise la securite terrain, au-dela du simple suivi des cultures."
    },
    @{
        Title = "Rapports mensuels"
        Subtitle = "Transformer les donnees en synthese exploitable"
        Bullets = @("Synthese par zone ou ferme", "Alertes, recommandations et incidents du mois", "Saisie des compteurs pour la partie eau", "Export du rapport pour garder une trace")
        Visual = "report"
        Notes = "Le rapport mensuel sert a prendre du recul sur l'evolution de la ferme."
    },
    @{
        Title = "Validation et tests"
        Subtitle = "Verification de la chaine complete"
        Bullets = @("Publication MQTT et ingestion backend validees", "Authentification, inscription et activation testees", "Diagnostic foliaire et historique verifies", "Alerte incendie MQ135 et rapports mensuels valides")
        Visual = "tests"
        Notes = "Les tests confirment que la chaine fonctionne de bout en bout."
    },
    @{
        Title = "Scenario de demonstration"
        Subtitle = "Parcours clair pour la soutenance"
        Bullets = @("Connexion admin et consultation du dashboard", "Validation d'une inscription agriculteur", "Reception de donnees capteurs et affichage des alertes", "Scan foliaire puis generation du rapport")
        Visual = "demo"
        Notes = "La demonstration doit montrer les elements les plus forts sans se disperser."
    },
    @{
        Title = "Limites et perspectives"
        Subtitle = "Une base solide, encore extensible"
        Bullets = @("Validation terrain longue duree a completer", "Enrichissement des datasets IA", "Optimisation energetique: batterie, solaire et deep sleep", "Notifications avancees et extension multi-cultures")
        Visual = "perspectives"
        Notes = "Les perspectives montrent que le projet peut continuer apres le PFE."
    },
    @{
        Title = "Conclusion"
        Subtitle = "AgroMind relie terrain, cloud, mobile et IA"
        Bullets = @("Une plateforme complete de smart farming", "Un backend robuste relie aux noeuds IoT", "Des interfaces web/mobile adaptees aux utilisateurs", "Une aide a la decision basee sur mesures, images et regles metier")
        Visual = "conclusion"
        Notes = "Je conclus en rappelant la valeur principale: rendre les donnees agricoles lisibles et actionnables."
    }
)

function Add-SlideVisual($slide, [string]$kind) {
    switch ($kind) {
        "agenda" {
            $labels = @("Besoin", "Architecture", "Images IA", "Validation")
            $x = 585
            for ($i = 0; $i -lt $labels.Count; $i++) {
                Add-Kpi $slide ("0" + ($i + 1)) $labels[$i] $x 205 78
                if ($i -lt $labels.Count - 1) { Add-LineArrow $slide ($x + 78) 247 ($x + 98) 247 | Out-Null }
                $x += 102
            }
        }
        "problem" {
            Add-PhotoCard $slide $assets.LeafSpot 585 150 285 240 "Exemple d'anomalie foliaire" | Out-Null
            Add-Tag $slide "Detection tardive" 640 420 155 | Out-Null
        }
        "objectives" {
            Add-PhotoCard $slide $assets.LeafPowder 575 150 150 150 "Photo terrain" | Out-Null
            Add-LabelCard $slide "Mesurer" "Capteurs sol, air et lumiere" 750 155 145 62
            Add-LabelCard $slide "Analyser" "IA + regles agronomiques" 750 240 145 62
            Add-LabelCard $slide "Agir" "Alertes et recommandations" 750 325 145 62
            Add-LineArrow $slide 823 217 823 240 | Out-Null
            Add-LineArrow $slide 823 302 823 325 | Out-Null
        }
        "solution" {
            Add-PhotoCard $slide $assets.Hero 575 145 305 172 "IoT + IA pour le smart farming" | Out-Null
            Add-LabelCard $slide "Chaine complete" "ESP32, MQTT, API, web, mobile et IA connectes dans une meme plateforme." 600 355 255 68 $colors.SoftMint
        }
        "usecase" {
            Add-Card $slide 570 150 335 260 $colors.White $colors.SoftGreen | Out-Null
            Add-PictureFit $slide $assets.UseCase 585 165 305 230 | Out-Null
        }
        "architecture" { Add-ArchitectureVisual $slide }
        "flow" {
            $steps = @("Capteurs", "MQTT", "FastAPI", "PostgreSQL", "Web/Mobile")
            $x = 560
            foreach ($s in $steps) {
                Add-LabelCard $slide $s "Flux de donnees" $x 235 88 70
                if ($s -ne $steps[-1]) { Add-LineArrow $slide ($x + 88) 270 ($x + 108) 270 | Out-Null }
                $x += 108
            }
        }
        "hardware" {
            Add-LabelCard $slide "ESP32" "Wi-Fi, MQTT, acquisition capteurs" 580 165 145 72
            Add-LabelCard $slide "Capteurs" "DHT22, BH1750, MQ135, RS-485" 755 165 145 72
            Add-LabelCard $slide "Alimentation" "Batterie + solaire + regulation" 580 275 145 72
            Add-LabelCard $slide "MAX485" "Interface capteur sol RS-485" 755 275 145 72
            Add-LineArrow $slide 725 201 755 201 | Out-Null
            Add-LineArrow $slide 725 311 755 311 | Out-Null
        }
        "json" { Add-JsonVisual $slide }
        "backend" {
            Add-ArchitectureVisual $slide
            Add-Tag $slide "JWT" 590 435 90 | Out-Null
            Add-Tag $slide "SQLAlchemy" 690 435 115 | Out-Null
            Add-Tag $slide "Pydantic" 815 435 100 | Out-Null
        }
        "registration" {
            $steps = @("pending_review", "admin review", "waiting install", "first data", "active")
            $x = 560
            foreach ($s in $steps) {
                Add-LabelCard $slide $s "workflow" $x 230 84 62
                if ($s -ne $steps[-1]) { Add-LineArrow $slide ($x + 84) 261 ($x + 101) 261 | Out-Null }
                $x += 101
            }
        }
        "web" { Add-WebMockup $slide 570 165 }
        "mobile" { Add-PhoneMockup $slide 650 145 }
        "leafdiagnostic" {
            Add-PhotoCard $slide $assets.LeafSpot 555 150 150 158 "Taches foliaires" | Out-Null
            Add-PhotoCard $slide $assets.LeafPowder 735 150 150 158 "Symptomes visuels" | Out-Null
            Add-LineArrow $slide 705 245 735 245 | Out-Null
            Add-LabelCard $slide "MobileNetV2" "Classe probable + score de confiance" 610 365 220 62 $colors.SoftMint
            Add-LineArrow $slide 665 326 695 365 | Out-Null
            Add-LineArrow $slide 810 326 755 365 | Out-Null
        }
        "pipeline" { Add-PipelineVisual $slide }
        "metrics" {
            Add-Card $slide 570 145 330 265 $colors.White $colors.SoftGreen | Out-Null
            Add-PictureFit $slide $assets.Confusion 592 165 286 205 | Out-Null
            Add-TextBox $slide "Matrice de confusion RF" 610 378 250 22 12 $colors.Dark $true 2 | Out-Null
        }
        "fire" {
            Add-LabelCard $slide "MQ135" "Gaz / fumee" 585 190 110 66
            Add-LabelCard $slide "Air" "Temperature + humidite" 730 190 130 66
            Add-LineArrow $slide 695 223 730 223 $colors.Red 2 | Out-Null
            Add-LabelCard $slide "fire_risk" "Alerte critique + notification" 645 310 170 72 $colors.PaleGold
        }
        "report" {
            Add-LabelCard $slide "Donnees mois" "Mesures, alertes, scans" 585 170 140 70
            Add-LabelCard $slide "Analyse" "Synthese et recommandations" 760 170 140 70
            Add-LabelCard $slide "Export" "Rapport mensuel" 672 305 140 70
            Add-LineArrow $slide 725 205 760 205 | Out-Null
            Add-LineArrow $slide 830 240 742 305 | Out-Null
        }
        "tests" {
            Add-Kpi $slide "10" "scenarios valides" 585 175 145
            Add-Kpi $slide "MQTT" "chaine testee" 755 175 145
            Add-Kpi $slide "IA" "scan + alertes" 585 305 145
            Add-Kpi $slide "REST" "web + mobile" 755 305 145
        }
        "demo" {
            $steps = @("Login", "Admin", "Donnees", "Alerte", "Scan", "Rapport")
            $x = 552
            for ($i = 0; $i -lt $steps.Count; $i++) {
                Add-LabelCard $slide $steps[$i] ("Etape " + ($i + 1)) $x 235 72 62
                if ($i -lt $steps.Count - 1) { Add-LineArrow $slide ($x + 72) 266 ($x + 88) 266 | Out-Null }
                $x += 88
            }
        }
        "perspectives" {
            Add-LabelCard $slide "Terrain" "Validation longue duree" 585 160 145 72
            Add-LabelCard $slide "Energie" "Solaire + batterie" 755 160 145 72
            Add-LabelCard $slide "IA" "Dataset plus riche" 585 285 145 72
            Add-LabelCard $slide "Produit" "Notifications avancees" 755 285 145 72
        }
        "conclusion" {
            if (Test-Path -LiteralPath $assets.Logo) {
                Add-PictureFit $slide $assets.Logo 680 160 120 120 | Out-Null
            }
            Add-TextBox $slide "Merci pour votre attention" 585 310 310 42 24 $colors.Green $true 2 | Out-Null
            Add-TextBox $slide "Questions ?" 645 360 190 35 20 $colors.Dark $true 2 | Out-Null
        }
        default {
            Add-PhotoCard $slide $assets.LeafPowder 600 150 255 220 "Visuel terrain" | Out-Null
        }
    }
}

$ppt = $null
$pres = $null
try {
    $ppt = New-Object -ComObject PowerPoint.Application
    $ppt.Visible = -1
    $pres = $ppt.Presentations.Add()
    $pageSetup = $pres.PageSetup
    $pageSetup.SlideWidth = 960
    $pageSetup.SlideHeight = 540

    for ($i = 0; $i -lt $slides.Count; $i++) {
        $data = $slides[$i]
        $slide = $pres.Slides.Add(($i + 1), 12)

        if ($data.Layout -eq "title") {
            $bg = $slide.Shapes.AddShape(1, 0, 0, 960, 540)
            $bg.Fill.ForeColor.RGB = $colors.White
            $bg.Line.Visible = 0
            $mintBand = $slide.Shapes.AddShape(1, 620, 0, 340, 540)
            $mintBand.Fill.ForeColor.RGB = $colors.SoftMint
            $mintBand.Line.Visible = 0
            $topBar = $slide.Shapes.AddShape(1, 0, 0, 960, 10)
            $topBar.Fill.ForeColor.RGB = $colors.Green
            $topBar.Line.Visible = 0
            if (Test-Path -LiteralPath $assets.LogoMark) {
                Add-PictureFit $slide $assets.LogoMark 72 54 64 64 | Out-Null
            }
            Add-TextBox $slide "Projet de Fin d'Etudes" 152 71 220 22 12 $colors.Green $true | Out-Null
            $title = Add-TextBox $slide $data.Title 70 142 500 72 54 $colors.Dark $true
            $sub = Add-TextBox $slide $data.Subtitle 74 220 520 52 21 $colors.Gray $false
            Add-LightTag $slide "IoT" 76 302 72 | Out-Null
            Add-LightTag $slide "FastAPI" 160 302 95 | Out-Null
            Add-LightTag $slide "IA" 268 302 72 | Out-Null
            Add-LightTag $slide "Web/Mobile" 352 302 120 | Out-Null
            Add-PhotoCard $slide $assets.LeafPowder 615 82 260 208 "Diagnostic foliaire par IA" | Out-Null
            Add-PhotoCard $slide $assets.LeafSpot 670 330 205 128 "Donnees terrain exploitables" | Out-Null
            Add-TextBox $slide "Smart Farming - IoT, backend, web, mobile et intelligence artificielle" 74 470 500 24 13 $colors.Dark $false | Out-Null
            Add-Animation $slide $title 10 1
            Add-Animation $slide $sub 10 1
        } else {
            Add-Header $slide $data.Title $data.Subtitle ($i + 1) $slides.Count
            Add-Bullets $slide $data.Bullets
            Add-SlideVisual $slide $data.Visual
        }

        try {
            $notes = $slide.NotesPage.Shapes.Placeholders(2)
            $notes.TextFrame.TextRange.Text = $data.Notes
        } catch {
        }
    }

    if (Test-Path -LiteralPath $outPath) {
        Remove-Item -LiteralPath $outPath -Force
    }
    $pres.SaveAs($outPath)
    Write-Host "Created $outPath"
} finally {
    if ($pres -ne $null) {
        try { $pres.Close() } catch {}
        [System.Runtime.InteropServices.Marshal]::ReleaseComObject($pres) | Out-Null
    }
    if ($ppt -ne $null) {
        try { $ppt.Quit() } catch {}
        [System.Runtime.InteropServices.Marshal]::ReleaseComObject($ppt) | Out-Null
    }
}
