$ErrorActionPreference = 'Stop'
$sourceRoot = $PSScriptRoot
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ('agentsfullai-vscode-' + [guid]::NewGuid())
$zipPath = $stage + '.zip'
try {
    $extension = Join-Path $stage 'extension'
    New-Item -ItemType Directory -Path $extension | Out-Null
    Copy-Item -LiteralPath (Join-Path $sourceRoot 'package.json'), (Join-Path $sourceRoot 'bootstrap.cjs'), (Join-Path $sourceRoot 'runtime-updater.cjs'), (Join-Path $sourceRoot 'runtime-files.json'), (Join-Path $sourceRoot 'extension.cjs'), (Join-Path $sourceRoot 'composer-session.cjs'), (Join-Path $sourceRoot 'draft-spacing.cjs'), (Join-Path $sourceRoot 'README.md'), (Join-Path $sourceRoot 'MAINTENANCE.md') -Destination $extension
    Copy-Item -LiteralPath (Join-Path $sourceRoot 'layouts') -Destination $extension -Recurse
    Copy-Item -LiteralPath (Join-Path $sourceRoot 'assets') -Destination $extension -Recurse
    Copy-Item -LiteralPath (Join-Path $sourceRoot '../antigravity-model-router-chat-button/extension/instruction-controller.cjs') -Destination $extension
    Copy-Item -LiteralPath (Join-Path $sourceRoot '../antigravity-model-router-chat-button/extension/cdp-client.cjs'), (Join-Path $sourceRoot '../antigravity-model-router-chat-button/extension/composer-button.cjs'), (Join-Path $sourceRoot '../antigravity-model-router-chat-button/extension/ui/composer-view.cjs') -Destination $extension
    # Packaging metadata is checked in; no modification of either installed IDE.
    Copy-Item -LiteralPath (Join-Path $sourceRoot 'extension.vsixmanifest'), (Join-Path $sourceRoot '[Content_Types].xml') -Destination $stage
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $zipPath)
    $output = Join-Path ([System.IO.Path]::GetTempPath()) 'agentsfullai-model-router-vscode-0.1.0.vsix'
    Copy-Item -LiteralPath $zipPath -Destination $output -Force
    Write-Output $output
} finally {
    # Only remove this build's immediate GUID-named children of the temp directory.
    $cleanupParent = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd([System.IO.Path]::DirectorySeparatorChar)
    $cleanupStage = [System.IO.Path]::GetFullPath($stage)
    if ([System.IO.Path]::GetDirectoryName($cleanupStage) -ne $cleanupParent -or
        [System.IO.Path]::GetFileName($cleanupStage) -notmatch '^agentsfullai-vscode-[0-9a-f-]{36}$' -or
        [System.IO.Path]::GetFullPath($zipPath) -ne ($cleanupStage + '.zip')) {
        throw 'Refusing cleanup outside the validated build staging directory.'
    }
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue }
}
