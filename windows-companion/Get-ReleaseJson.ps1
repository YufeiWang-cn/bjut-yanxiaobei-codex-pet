param(
    [uri]$Url = 'https://api.github.com/repos/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest',
    [int]$TimeoutMilliseconds = 6000
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$handler = [Net.Http.HttpClientHandler]::new()
$client = $null
try {
    # Windows Internet Options include the system proxy and PAC configuration.
    # Explicit environment variables are useful when the proxy app does not set them.
    $proxyAddress = @($env:HTTPS_PROXY, $env:https_proxy, $env:ALL_PROXY, $env:all_proxy) |
        Where-Object { $_ } | Select-Object -First 1
    $noProxy = @($env:NO_PROXY, $env:no_proxy) | Where-Object { $_ } | Select-Object -First 1
    $bypass = $false
    if ($noProxy) {
        foreach ($entry in ($noProxy -split ',')) {
            $hostPattern = $entry.Trim().ToLowerInvariant()
            if ($hostPattern -eq '*' -or $hostPattern -eq $Url.Host.ToLowerInvariant() -or
                ($hostPattern.StartsWith('.') -and $Url.Host.ToLowerInvariant().EndsWith($hostPattern))) {
                $bypass = $true; break
            }
        }
    }
    if ($bypass) { $handler.UseProxy = $false }
    elseif ($proxyAddress) {
        if ($proxyAddress -notmatch '^[a-z]+://') { $proxyAddress = 'http://' + $proxyAddress }
        $proxyUri = [uri]$proxyAddress
        if ($proxyUri.Scheme -notin @('http','https')) { throw 'Unsupported proxy scheme' }
        $handler.Proxy = [Net.WebProxy]::new($proxyUri)
    } else {
        $handler.Proxy = [Net.WebRequest]::GetSystemWebProxy()
    }
    $handler.AllowAutoRedirect = $false
    $handler.UseCookies = $false
    $handler.AutomaticDecompression = [Net.DecompressionMethods]::GZip -bor [Net.DecompressionMethods]::Deflate
    $handler.DefaultProxyCredentials = [Net.CredentialCache]::DefaultCredentials
    $client = [Net.Http.HttpClient]::new($handler)
    $client.Timeout = [TimeSpan]::FromMilliseconds($TimeoutMilliseconds)
    # Node coordinates the deadlines and cancels outstanding requests when a
    # source wins. Keep redirects off for both API and feed. For /latest read
    # only the status and the Location header, never follow the URL.
    $atom = $Url.AbsoluteUri -eq 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases.atom'
    $stable = $Url.AbsoluteUri -eq 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest'
    $request = $null; $response = $null; $stream = $null; $buffer = $null
    $cancellation = [Threading.CancellationTokenSource]::new()
    try {
        $cancellation.CancelAfter($TimeoutMilliseconds)
        $method = if ($stable) { [Net.Http.HttpMethod]::Head } else { [Net.Http.HttpMethod]::Get }
        $request = [Net.Http.HttpRequestMessage]::new($method, $Url)
        $request.Headers.UserAgent.ParseAdd('BJUT-YanXiaoBei-update-check')
        $request.Headers.Accept.ParseAdd($(if ($atom) { 'application/atom+xml' } elseif ($stable) { 'text/html' } else { 'application/vnd.github+json' }))
        $response = $client.SendAsync($request, [Net.Http.HttpCompletionOption]::ResponseHeadersRead, $cancellation.Token).GetAwaiter().GetResult()
        if ($stable -and [int]$response.StatusCode -eq 302) {
            [Console]::WriteLine('REDIRECT|' + $response.Headers.Location.OriginalString)
            return
        }
        if ($stable -or [int]$response.StatusCode -ne 200) {
            [Console]::WriteLine('ERROR|HTTP|' + [int]$response.StatusCode)
            return
        }
        if ($response.Content.Headers.ContentLength -gt 524288) { throw 'Response too large' }
        $stream = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
        $buffer = [IO.MemoryStream]::new()
        $chunk = [byte[]]::new(8192)
        while (($read = $stream.ReadAsync($chunk, 0, $chunk.Length, $cancellation.Token).GetAwaiter().GetResult()) -gt 0) {
            if ($buffer.Length + $read -gt 524288) { throw 'Response too large' }
            $buffer.Write($chunk, 0, $read)
        }
        # Base64 is ASCII, so the parent Node process is independent of the PS 5.1 code page.
        $prefix = if ($atom) { 'ATOM|' } else { '' }
        [Console]::WriteLine($prefix + [Convert]::ToBase64String($buffer.ToArray()))
    } catch [System.OperationCanceledException] {
        [Console]::WriteLine('ERROR|TIMEOUT')
    } finally {
        if ($buffer) { $buffer.Dispose() }
        if ($stream) { $stream.Dispose() }
        if ($response) { $response.Dispose() }
        if ($request) { $request.Dispose() }
        $cancellation.Dispose()
    }
} catch {
    [Console]::WriteLine('ERROR|NETWORK')
} finally {
    if ($client) { $client.Dispose() } else { $handler.Dispose() }
}
