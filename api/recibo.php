<?php
declare(strict_types=1);
/* Recibo em PDF, sem depender de biblioteca */
function extenso(float $v): string {
  $u = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  $d = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  $c = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  $cem = function (int $n) use ($u, $d, $c): string { if ($n === 100) return 'cem'; $r = []; if ($n >= 100) { $r[] = $c[intdiv($n, 100)]; $n %= 100; } if ($n >= 20) { $r[] = $d[intdiv($n, 10)]; $n %= 10; } if ($n) $r[] = $u[$n]; return implode(' e ', $r); };
  $t = (int)round($v * 100); $ct = $t % 100; $n = intdiv($t, 100); $mi = intdiv($n, 1000000); $ml = intdiv($n % 1000000, 1000); $un = $n % 1000; $p = [];
  if ($mi) $p[] = $cem($mi) . ($mi > 1 ? ' milhões' : ' milhão'); if ($ml) $p[] = $ml === 1 ? 'mil' : $cem($ml) . ' mil'; if ($un) $p[] = $cem($un);
  $s = ''; foreach ($p as $i => $x) $s .= $i ? ($i === count($p) - 1 && ($un === 0 || $un <= 100 || $un % 100 === 0) ? ' e ' : ' ') . $x : $x;
  if ($n) $s .= ($mi && !$ml && !$un ? ' de' : '') . ($n === 1 ? ' real' : ' reais');
  if ($ct) $s .= ($n ? ' e ' : '') . $cem($ct) . ($ct === 1 ? ' centavo' : ' centavos');
  return $s ?: 'zero real';
}
function pdf_ansi(string $s): string { return (string)@iconv('UTF-8', 'CP1252//TRANSLIT//IGNORE', $s); }
function pdf_larg(string $s, float $tam, bool $b): float {    // largura aproximada da Helvetica, para quebrar as linhas
  $n = 0; foreach (str_split($s) as $ch) $n += match (true) { str_contains(" .,:;!/|'()-ijltfrI[]", $ch) => 320, str_contains('mwMW@%', $ch) => 860, ctype_upper($ch) || ord($ch) >= 192 && ord($ch) < 224 => 710, default => 556 };
  return $n * $tam / 1000 * ($b ? 1.06 : 1);
}
/* $linhas: [rótulo, valor] */
function recibo_pdf(string $titulo, string $numero, string $valor, string $frase, array $linhas): string {
  $o = ''; $y = 128.0;
  $txt = function (string $s, float $x, float $y, float $tam, bool $b = false, string $cor = '0.008 0.145 0.255') use (&$o) { $o .= sprintf("BT /F%d %.1F Tf %s rg %.2F %.2F Td (%s) Tj ET\n", $b ? 2 : 1, $tam, $cor, $x, 842 - $y, addcslashes(pdf_ansi($s), "\\()\r\n")); };
  $quebra = function (string $s, float $larg, float $tam, bool $b): array { $r = []; $l = ''; foreach (preg_split('/\s+/u', trim($s)) as $p) { $n = $l === '' ? $p : "$l $p"; if ($l !== '' && pdf_larg(pdf_ansi($n), $tam, $b) > $larg) { $r[] = $l; $l = $p; } else $l = $n; } $r[] = $l; return $r; };
  $o .= "0.008 0.145 0.255 rg 0 750 595 92 re f\n"; $img = null; $lg = dirname(__DIR__) . '/img/logo-mm-claro.png';
  if (function_exists('imagecreatefrompng') && is_file($lg) && ($g = @imagecreatefrompng($lg))) {
    $w = 237; $h = (int)round($w * imagesy($g) / imagesx($g)); $f = imagecreatetruecolor($w, $h); imagefill($f, 0, 0, imagecolorallocate($f, 2, 37, 65)); imagecopyresampled($f, $g, 0, 0, 0, 0, $w, $h, imagesx($g), imagesy($g));
    ob_start(); imagejpeg($f, null, 92); $img = [ob_get_clean(), $w, $h]; $o .= sprintf("q 79 0 0 %.1F 48 %.1F cm /L Do Q\n", 79 * $h / $w, 796 - 79 * $h / $w / 2);
  }
  $txt('MM ADMINISTRAÇÃO', 142, 44, 14, true, '1 1 1'); $txt('Gestão condominial · Síndico profissional', 142, 62, 9, false, '0.765 0.812 0.859');
  $txt($titulo, 48, $y, 18, true); $n = 'Nº ' . $numero; $txt($n, 547 - pdf_larg(pdf_ansi($n), 12, true), $y, 12, true); $y += 42;
  $txt($valor, 48, $y, 22, true); $y += 30;
  foreach ($quebra($frase, 490, 11.5, false) as $l) { $txt($l, 48, $y, 11.5); $y += 17; } $y += 14;
  foreach ($linhas as [$k, $v]) { if ((string)$v === '') continue; $txt($k, 48, $y, 10, false, '0.27 0.31 0.36'); foreach ($quebra((string)$v, 350, 10.5, true) as $l) { $txt($l, 190, $y, 10.5, true); $y += 15; } $y += 5; $o .= sprintf("0.85 0.86 0.87 RG 0.6 w 48 %.1F m 547 %.1F l S\n", 842 - $y + 9, 842 - $y + 9); $y += 7; }
  $txt('Emitido em ' . hojeSP('d/m/Y H:i') . '. Este recibo não substitui a nota fiscal de serviço.', 48, 806, 8.5, false, '0.42 0.46 0.5');
  $ob = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R/F2 6 0 R>>' . ($img ? '/XObject<</L 7 0 R>>' : '') . '>>>>',
    '<</Length ' . strlen($o) . ">>stream\n$o\nendstream", '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'];
  if ($img) $ob[] = "<</Type/XObject/Subtype/Image/Width $img[1]/Height $img[2]/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length " . strlen($img[0]) . ">>stream\n$img[0]\nendstream";
  $p = "%PDF-1.4\n"; $pos = []; foreach ($ob as $i => $x) { $pos[] = strlen($p); $p .= ($i + 1) . " 0 obj$x endobj\n"; }
  $ini = strlen($p); $p .= "xref\n0 " . (count($ob) + 1) . "\n0000000000 65535 f \n"; foreach ($pos as $x) $p .= sprintf("%010d 00000 n \n", $x);
  return $p . 'trailer<</Size ' . (count($ob) + 1) . "/Root 1 0 R>>\nstartxref\n$ini\n%%EOF";
}
