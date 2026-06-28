# run_companies.ps1
# Calls the InvestIQ API for each company, buffers the full SSE stream,
# merges all state updates, and writes the final merged state to a JSON file.

param(
    [string[]]$Companies = @("Nvidia", "Infosys", "Tesla", "Apple"),
    [string]$OutputDir = ".\run_results",
    [string]$Url = "http://localhost:3000/api/research"
)

if (-not (Test-Path $OutputDir)) { New-Item -ItemType Directory -Path $OutputDir | Out-Null }

function Merge-State {
    param($Acc, $Update)
    $out = $Acc.PSObject.Copy()
    foreach ($key in $Update.PSObject.Properties.Name) {
        $v = $Update.$key
        if ($key -eq "sources" -or $key -eq "errors") {
            $existing = if ($null -ne $out.$key) { $out.$key } else { @() }
            $out | Add-Member -Force -MemberType NoteProperty -Name $key -Value ($existing + $v)
        } else {
            $out | Add-Member -Force -MemberType NoteProperty -Name $key -Value $v
        }
    }
    return $out
}

foreach ($company in $Companies) {
    Write-Host "`n=== $company ===" -ForegroundColor Cyan

    $slug = $company -replace "[^a-zA-Z0-9]","_"
    $outFile = Join-Path $OutputDir "$slug.json"

    $body = [System.Text.Encoding]::UTF8.GetBytes("{`"companyName`":`"$company`"}")
    $client = [System.Net.WebClient]::new()
    $client.Headers.Add("Content-Type", "application/json")

    $start = Get-Date
    try {
        $rawBytes = $client.UploadData($Url, "POST", $body)
        $elapsed  = [math]::Round(((Get-Date) - $start).TotalSeconds, 1)
        $text     = [System.Text.Encoding]::UTF8.GetString($rawBytes)
    } catch {
        Write-Host "  ERROR: $_" -ForegroundColor Red
        continue
    }

    # Parse SSE events
    $acc = [PSCustomObject]@{}
    $nodeLog = @()

    $events = $text -split "`n`n" | Where-Object { $_ -match "^data:" }
    foreach ($ev in $events) {
        $json = $ev -replace "^data:\s*", ""
        try {
            $obj = $json | ConvertFrom-Json
            if ($obj.done) {
                Write-Host "  Done in ${elapsed}s — $($events.Count) events received" -ForegroundColor Green
            } elseif ($obj.error) {
                Write-Host "  Pipeline error: $($obj.error)" -ForegroundColor Red
            } elseif ($obj.node) {
                $nodeLog += $obj.node
                Write-Host "  ✓ $($obj.node)" -ForegroundColor DarkGray
                $acc = Merge-State -Acc $acc -Update $obj.state
            }
        } catch { }
    }

    # Build output record
    $record = [PSCustomObject]@{
        company       = $company
        capturedAt    = (Get-Date -Format "yyyy-MM-ddTHH:mm:ss")
        elapsedSec    = $elapsed
        nodesCompleted = $nodeLog
        state         = $acc
    }

    $record | ConvertTo-Json -Depth 20 | Out-File -Encoding utf8 $outFile
    Write-Host "  Saved → $outFile"
}

Write-Host "`nAll done." -ForegroundColor Green
