param([Parameter(Mandatory=$true)][string]$Plan)
# Lit un plan JSON [{voix, texte, sortie}] et écrit un WAV par réplique avec les voix OneCore (WinRT), hors ligne.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Wait-Op($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$voix = @{}
foreach ($v in [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices) { $voix[$v.DisplayName] = $v }
$items = Get-Content -Raw -Encoding UTF8 $Plan | ConvertFrom-Json
foreach ($it in $items) {
  if (-not $voix.ContainsKey($it.voix)) { throw "voix absente : $($it.voix) ; présentes : $($voix.Keys -join ', ')" }
  $synth.Voice = $voix[$it.voix]
  $stream = Wait-Op ($synth.SynthesizeTextToStreamAsync($it.texte)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
  $n = [uint32]$stream.Size
  $null = Wait-Op ($reader.LoadAsync($n)) ([uint32])
  $bytes = New-Object byte[] $n
  $reader.ReadBytes($bytes)
  [System.IO.File]::WriteAllBytes($it.sortie, $bytes)
}
"ok $($items.Count)"
