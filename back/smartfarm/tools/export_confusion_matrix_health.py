from pathlib import Path

import joblib
import pandas as pd
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    dataset_path = root / "ai" / "datasets" / "generated" / "health_training_data.csv"
    model_path = root / "ai" / "models" / "health_rf_model.pkl"
    output_dir = root / "docs" / "images"
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / "figure_confusion_matrix_health_rf.png"
    output_csv = output_dir / "figure_confusion_matrix_health_rf.csv"

    if not dataset_path.exists():
        raise FileNotFoundError(f"Dataset introuvable: {dataset_path}")
    if not model_path.exists():
        raise FileNotFoundError(f"Modele introuvable: {model_path}")

    df = pd.read_csv(dataset_path)
    features = ["temperature", "humidity", "soilHumidity", "soilTemperature", "soilEC", "light", "ppm"]
    target = "target"

    missing = [col for col in features + [target] if col not in df.columns]
    if missing:
        raise ValueError(f"Colonnes manquantes dans dataset: {missing}")

    x = df[features]
    y = df[target]

    _, x_test, _, y_test = train_test_split(
        x,
        y,
        test_size=0.2,
        random_state=42,
        stratify=y,
    )

    model = joblib.load(model_path)
    y_pred = model.predict(x_test)

    labels = sorted(y.unique().tolist())
    cm = confusion_matrix(y_test, y_pred, labels=labels)
    cm_df = pd.DataFrame(cm, index=labels, columns=labels)
    cm_df.to_csv(output_csv, index=True)

    # Try to export as image if plotting libraries are available.
    try:
        import matplotlib.pyplot as plt
        import seaborn as sns

        plt.figure(figsize=(7, 5))
        sns.heatmap(
            cm,
            annot=True,
            fmt="d",
            cmap="YlGnBu",
            xticklabels=labels,
            yticklabels=labels,
        )
        plt.title("Matrice de confusion - RandomForest (Etat de zone)")
        plt.xlabel("Classe predite")
        plt.ylabel("Classe reelle")
        plt.tight_layout()
        plt.savefig(output_path, dpi=220)
        plt.close()
        print(f"[OK] Image exportee: {output_path}")
    except Exception as exc:
        print(f"[WARN] Export image non disponible ({exc}).")
        print("[INFO] Matrice exportee en CSV, utilisable dans Excel/Sheets.")

    print("=== Classification Report ===")
    print(classification_report(y_test, y_pred))
    print(f"[OK] CSV exporte: {output_csv}")


if __name__ == "__main__":
    main()
