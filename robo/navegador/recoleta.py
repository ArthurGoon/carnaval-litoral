#!/usr/bin/env python3
"""Recoleta do Booking e da OLX pelo navegador embutido do Claude (os dois bloqueiam navegador automatizado).

Passo a passo completo em robo/navegador/RECOLETA.md. Comandos:
  python3 robo/navegador/recoleta.py iniciar [--pasta DIR]   liga o receptor em 127.0.0.1:8765 gravando em dados/<hoje>/
  python3 robo/navegador/recoleta.py js booking|olx          imprime a linha de JS que instala o extrator na aba
  python3 robo/navegador/recoleta.py conferir [--pasta DIR]  mostra quantos imoveis chegaram de cada site
  python3 robo/navegador/recoleta.py terminar                desliga o receptor, junta, publica no GitHub
"""
import json, os, signal, subprocess, sys, time, datetime

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PID = os.path.join(RAIZ, 'dados', 'receptor.pid')
NODE = '/home/arthur/.nvm/versions/node/v24.21.0/bin/node'


def pasta_arg():
    if '--pasta' in sys.argv:
        return os.path.abspath(sys.argv[sys.argv.index('--pasta') + 1])
    return os.path.join(RAIZ, 'dados', datetime.date.today().isoformat())


def parar_receptor():
    if os.path.exists(PID):
        try:
            os.kill(int(open(PID).read()), signal.SIGTERM)
        except (ProcessLookupError, ValueError):
            pass
        os.remove(PID)
    # um receptor antigo esquecido na porta tambem sai
    subprocess.run(['pkill', '-f', 'receptor_local.py'], check=False)


def iniciar():
    pasta = pasta_arg()
    os.makedirs(pasta, exist_ok=True)
    parar_receptor()
    time.sleep(0.5)
    log = open(os.path.join(RAIZ, 'dados', 'receptor.log'), 'a')
    p = subprocess.Popen([sys.executable, os.path.join(RAIZ, 'scrapers', 'navegador', 'receptor_local.py'), pasta],
                         stdout=log, stderr=log, start_new_session=True)
    open(PID, 'w').write(str(p.pid))
    time.sleep(1)
    print('receptor ligado em http://127.0.0.1:8765, gravando em', pasta)


def js(site):
    arq = {'booking': 'booking.js', 'olx': 'olx.js'}[site]
    src = open(os.path.join(RAIZ, 'robo', 'navegador', arq), encoding='utf-8').read()
    chave = {'booking': 'v2_bk', 'olx': 'v2_olx'}[site]
    # instala o extrator e zera o que sobrou da recoleta anterior
    print(f"localStorage.setItem('v2_src', {json.dumps(src, ensure_ascii=False)}); localStorage.removeItem('{chave}'); 'instalado'")


def conferir():
    pasta = pasta_arg()
    for nome in ('booking', 'olx'):
        f = os.path.join(pasta, nome + '.json')
        if not os.path.exists(f):
            print(nome, 'ainda nao chegou'); continue
        l = json.load(open(f))
        cid = {}
        for x in l:
            cid[x.get('cidade')] = cid.get(x.get('cidade'), 0) + 1
        print(nome, len(l), 'imoveis', dict(sorted(cid.items(), key=lambda k: -k[1])[:14]))


def terminar():
    parar_receptor()
    # espera a rotina diaria das 9h terminar, para nao publicarem ao mesmo tempo
    for _ in range(90):
        r = subprocess.run(['systemctl', '--user', 'is-active', 'carnaval-litoral.service'], capture_output=True, text=True)
        if r.stdout.strip() not in ('active', 'activating'):
            break
        print('rotina diaria ainda rodando, esperando 1 min'); sys.stdout.flush(); time.sleep(60)
    conferir()
    env = dict(os.environ, PATH=os.path.dirname(NODE) + ':' + os.environ.get('PATH', ''))
    r = subprocess.run([NODE, 'robo/juntar.mjs'], cwd=RAIZ, env=env, capture_output=True, text=True)
    print('\n'.join(r.stdout.splitlines()[:4]))
    if r.returncode:
        print('FALHOU AO JUNTAR', r.stderr[-800:]); sys.exit(1)
    subprocess.run(['git', 'add', '-A', 'docs'], cwd=RAIZ, check=True)
    hoje = datetime.date.today().strftime('%d/%m')
    c = subprocess.run(['git', 'commit', '-q', '-m', f'Booking e OLX de {hoje}'], cwd=RAIZ)
    if c.returncode == 0:
        subprocess.run(['git', 'pull', '-q', '--rebase'], cwd=RAIZ, check=False)
        p = subprocess.run(['git', 'push', '-q'], cwd=RAIZ)
        print('publicado' if p.returncode == 0 else 'FALHOU AO ENVIAR AO GITHUB')
    else:
        print('nada mudou no site')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'iniciar': iniciar()
    elif cmd == 'js': js(sys.argv[2])
    elif cmd == 'conferir': conferir()
    elif cmd == 'terminar': terminar()
    else: print(__doc__)
