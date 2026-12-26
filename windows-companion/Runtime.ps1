function Get-CompanionDataRoot {
    if ($env:YANXIAOBEI_DATA_DIR) { return [IO.Path]::GetFullPath($env:YANXIAOBEI_DATA_DIR) }
    return Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'BJUT-YanXiaoBei'
}

function Get-CompanionNode {
    if ($env:NODE_EXE -and (Test-Path -LiteralPath $env:NODE_EXE -PathType Leaf)) { return $env:NODE_EXE }
    $command = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }
    throw '未找到 Node.js。请安装 Node.js 22 或更高版本并勾选添加到 PATH，或把 NODE_EXE 指向 node.exe，然后重新启动桌宠。'
}
