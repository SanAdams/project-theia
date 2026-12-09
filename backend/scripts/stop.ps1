# Only this checkout's Vite server: other projects and other worktrees keep running.
# npm launches it as ...\web\node_modules\.bin\..\vite\bin\vite.js, hence two checks.
$webModules = (Resolve-Path "$PSScriptRoot\..\..\web").Path + '\node_modules\'

$procs = Get-WmiObject Win32_Process | Where-Object {
    ($_.Name -eq 'python.exe' -and $_.CommandLine -like '*uvicorn*') -or
    ($_.Name -eq 'node.exe'   -and $_.CommandLine -like "*$webModules*" -and $_.CommandLine -like '*vite*')
}

if ($procs) {
    $procs | ForEach-Object {
        Write-Host "Stopping $($_.Name) (PID $($_.ProcessId)): $($_.CommandLine.Substring(0, [Math]::Min(80, $_.CommandLine.Length)))"
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Write-Host 'Snap and Scan stopped.'
} else {
    Write-Host 'No Snap and Scan processes found.'
}
