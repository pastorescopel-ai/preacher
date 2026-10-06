#!/bin/bash
# Preacher: converte PowerPoint (.pptx/.ppt) em PDF usando o PowerPoint instalado no Mac.
# O PDF sai idêntico ao original (fontes embutidas, imagens, efeitos). Depois, no app,
# envie o PDF + o .pptx em "Importar PPT/PDF".
# Uso: ./pptx-para-pdf.sh arquivo1.pptx [arquivo2.pptx ...]
#      (ou arraste os arquivos para o "Converter PPT.command")
OUT="$HOME/Documents/Preacher-Slides"
mkdir -p "$OUT"
[ $# -eq 0 ] && { echo "Informe ao menos um arquivo .pptx"; exit 1; }
for f in "$@"; do
  [ -f "$f" ] || { echo "Não encontrei: $f"; continue; }
  abs="$(cd "$(dirname "$f")" && pwd)/$(basename "$f")"
  base="$(basename "${f%.*}")"
  pdf="$OUT/$base.pdf"
  rm -f "$pdf"
  echo "Convertendo: $base ..."
  osascript <<APPLESCRIPT
tell application "Microsoft PowerPoint"
  open POSIX file "$abs"
  set pres to active presentation
  save pres in POSIX file "$pdf" as save as PDF
  close pres saving no
end tell
APPLESCRIPT
  if [ -s "$pdf" ]; then
    cp -n "$abs" "$OUT/" 2>/dev/null
    echo "  OK: $pdf"
  else
    echo "  FALHOU: o PowerPoint não gerou o PDF (veja se ele pediu alguma permissão)."
  fi
done
open "$OUT"
