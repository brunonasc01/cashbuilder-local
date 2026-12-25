"""Gera index.html (arquivo único e offline) a partir de app/.

Uso: python build.py

Cada linha "/* @include caminho */" de app/template.html é trocada pelo conteúdo
do arquivo correspondente. A ordem das linhas no template é a ordem no arquivo final.
"""
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
APP = RAIZ / "app"
SAIDA = RAIZ / "index.html"
INCLUDE = re.compile(r"^/\* @include (\S+) \*/\n", re.MULTILINE)


def ler(caminho):
    texto = caminho.read_text(encoding="utf-8")
    return texto if texto.endswith("\n") else texto + "\n"


def montar():
    template = ler(APP / "template.html")
    listados = INCLUDE.findall(template)
    existentes = {p.relative_to(APP).as_posix() for ext in ("css", "js") for p in APP.rglob(f"*.{ext}")}

    erros = [f"não existe: app/{n}" for n in listados if n not in existentes]
    erros += [f"falta incluir em app/template.html: {n}" for n in sorted(existentes - set(listados))]
    erros += [f"incluído mais de uma vez: {n}" for n in sorted({n for n in listados if listados.count(n) > 1})]
    if erros:
        sys.exit("Build cancelado:\n  " + "\n  ".join(erros))

    return INCLUDE.sub(lambda m: ler(APP / m.group(1)), template)


if __name__ == "__main__":
    html = montar()
    SAIDA.write_text(html, encoding="utf-8", newline="\n")
    print(f"{SAIDA.relative_to(RAIZ).as_posix()} gerado ({SAIDA.stat().st_size / 1024:.0f} KB)")
