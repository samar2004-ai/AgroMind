param(
    [ValidateSet("smoke", "full")]
    [string]$Mode = "smoke"
)

$ErrorActionPreference = "Stop"

# Cooler CPU profile for TensorFlow on Windows CPU
$env:TF_CPP_MIN_LOG_LEVEL = "2"
$env:OMP_NUM_THREADS = "2"
$env:TF_NUM_INTRAOP_THREADS = "2"
$env:TF_NUM_INTEROP_THREADS = "1"

if ($Mode -eq "smoke") {
    py -3.12 ai/plant_disease/train_model.py `
        --batch-size 4 `
        --epochs-head 1 `
        --epochs-finetune 0 `
        --max-train-batches 30 `
        --max-val-batches 8
    exit $LASTEXITCODE
}

py -3.12 ai/plant_disease/train_model.py `
    --batch-size 4 `
    --epochs-head 4 `
    --epochs-finetune 1
exit $LASTEXITCODE
