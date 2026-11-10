$ErrorActionPreference = 'Stop'
$sourceRoot = $PSScriptRoot
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ('agentsfullai-anti-ide-' + [guid]::NewGuid())
$zipPath = $stage + '.zip'
try {
    $extension = Join-Path $stage 'extension'
    New-Item -ItemType Directory -Path $extension | Out-Null
    $extensionSrc = Join-Path $sourceRoot 'extension'
    Get-ChildItem -LiteralPath $extensionSrc | Copy-Item -Destination $extension -Recurse
    Copy-Item -LiteralPath (Join-Path $sourceRoot 'extension.vsixmanifest'), (Join-Path $sourceRoot '[Content_Types].xml') -Destination $stage
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $zipPath)
    $output = Join-Path ([System.IO.Path]::GetTempPath()) 'agentsfullai-model-router-anti-ide-0.3.1.vsix'
    Copy-Item -LiteralPath $zipPath -Destination $output -Force
    Write-Output $output
} finally {
    $cleanupParent = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd([System.IO.Path]::DirectorySeparatorChar)
    $cleanupStage = [System.IO.Path]::GetFullPath($stage)
    if ([System.IO.Path]::GetDirectoryName($cleanupStage) -ne $cleanupParent -or
        [System.IO.Path]::GetFileName($cleanupStage) -notmatch '^agentsfullai-anti-ide-[0-9a-f-]{36}$' -or
        [System.IO.Path]::GetFullPath($zipPath) -ne ($cleanupStage + '.zip')) {
        throw 'Refusing cleanup outside the validated build staging directory.'
    }
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue }
}
