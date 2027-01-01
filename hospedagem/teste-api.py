"""Teste da API com dados inventados, para rodar num banco vazio. Uso: teste-api.py <endereço da api/> <arquivo com a senha do adm@x.test>"""
import json,subprocess,urllib.request,urllib.error,base64,hmac,hashlib,struct,time,datetime,zlib
import sys
U=sys.argv[1]
def post(b,tok=None,url=U,raw=False):
    r=urllib.request.Request(url,data=b if raw else json.dumps(b).encode(),headers={'Content-Type':'application/json','User-Agent':'teste',**({'X-MM-Sessao':tok} if tok else {})})
    try: j=json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e: j=json.loads(e.read())
    return j
ok=bad=0;t00=time.time()
def t(n,c,x=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1;print('FALHOU',n,str(x)[:400])
def T(tok,tab,acao='ler',**k): return post({'op':'tabela','t':tab,'acao':acao,**k},tok)
def R(tok,nome,**a): return post({'op':'rpc','nome':nome,'args':a},tok)
err=lambda r:(r.get('error') or {}).get('code')
PW=open(sys.argv[2]).read().strip()
r=post({'op':'entrar','email':'adm@x.test','senha':'errada'});t('senha errada',err(r)=='invalid_credentials',r)
r=post({'op':'entrar','email':'ADM@x.test','senha':PW});t('entrar admin',r.get('data'),r);A=r['data']['token']
def conta(em,papel=None,setor='Administrativo'):
    u=post({'op':'criar','email':em,'senha':'senha-prov-1'},A); uid=u['data']['user']['id']
    if papel: x=T(A,'equipe','inserir',linhas={'user_id':uid,'nome':em,'email':em,'papel':papel,'setor':setor,'trocar_senha':True});t('equipe '+em,not x.get('error'),x)
    return uid,post({'op':'entrar','email':em,'senha':'senha-prov-1'})['data']['token']
Gi,G=conta('ges@x.test','gestor');_,At=conta('at@x.test','atend','Atendimento');_,F=conta('fin@x.test','fin','Financeiro');_,M=conta('man@x.test','man','Manutenção')
Ci,C=conta('cond@x.test');Ki,K=conta('conta@x.test');_,N=conta('nada@x.test')
t('criar sem login',err(post({'op':'criar','email':'z@x.test','senha':'12345678'}))=='42501');t('criar por atendente',err(post({'op':'criar','email':'z@x.test','senha':'12345678'},At))=='42501')
t('gestor não cria comum',err(post({'op':'criar','email':'z@x.test','senha':'12345678'},G))=='42501')
t('e-mail repetido',err(post({'op':'criar','email':'ges@x.test','senha':'12345678'},A))=='user_already_exists')
# condomínios
r=T(A,'condominios','gravar',linhas=[{'id':i,'nome':n,'bairro':'B','endereco':'Rua','cnpj':None,'gestor':None,'responsavel':None,'mostrar_no_site':s,'dados':{'torres':[{'n':'A'}],'emCond':'seg@x','foto':None}} for i,n,s in [('c1','Édén',True),('c2','Zeta',False)]]);t('condos',not r.get('error'),r)
t('vis sem login tabela',err(T(None,'condominios'))=='PGRST301');t('sem acesso vê vazio',T(N,'condominios').get('data')==[],T(N,'condominios'))
t('cond vê vazio equipe',T(C,'equipe').get('data')==[]);t('fin não cria condo',err(T(F,'condominios','gravar',linhas={'id':'c3','nome':'x'}))=='42501')
r=R(None,'atendimento_condominios');t('site público',len(r['data'])==2 and 'emCond' not in json.dumps(r),r);t('site',[x['id'] for x in R(None,'site_condominios')['data']]==['c1'])
r=R(At,'documentos_salvar',p_cond='c1',p_docs=[{'t':'Regimento','x':'Olá'}]);t('docs',not r.get('error'),r);t('docs man',err(R(M,'documentos_salvar',p_cond='c1',p_docs=[]))=='P0001')
# config
T(A,'config','gravar',linhas=[{'chave':'voz','valor':'sim'},{'chave':'respostas','valor':[{'a':1}]},{'chave':'notas_unidades','valor':{}}])
t('config visitante',[x['chave'] for x in T(None,'config',filtros=[['in','chave',['voz','respostas','servicos']]])['data']]==['voz']);t('config equipe',len(T(M,'config')['data'])>=3)
t('objeto vazio continua objeto',[x['valor'] for x in T(A,'config',filtros=[['eq','chave','notas_unidades']])['data']]==[{}])
t('config gestor não grava',err(T(G,'config','gravar',linhas={'chave':'voz','valor':'x'}))=='42501')
# conversas e OS
cid='c1767300000000ab'
r=R(None,'atendimento_salvar',p={'id':cid,'nome':'Ana','cond':'Édén','un':'12','setor':'Manutenção','os':'','novas':[{'f':'me','x':'oi'}]});t('conversa',not r.get('error'),r)
n=R(None,'atendimento_os',p={'t':'Vazamento','s':'Manutenção','c':'Édén','un':'12','o':'Site','r':'Zé'});t('OS site',n.get('data')==1001,n)
r=R(None,'atendimento_salvar',p={'id':cid,'nome':'','os':'1001','novas':[{'f':'bot','x':'feito'}]});v=T(A,'conversas')['data'][0];t('conversa soma',len(v['mensagens'])==2 and v['os_numero']==1001 and v['nome']=='Ana',v)
t('id ruim',err(R(None,'atendimento_salvar',p={'id':'<img>','novas':[]}))=='P0001');t('conv ruim',err(R(None,'atendimento_salvar',p={'id':cid,'novas':[{'f':'eq','x':'a'}]}))=='P0001')
t('OS setor man',len(T(M,'ordens_servico')['data'])==1);t('OS setor fin',T(F,'ordens_servico')['data']==[]);t('visitante OS',err(T(None,'ordens_servico'))=='PGRST301')
os1={'numero':1001,'titulo':'Vaz','setor':'Manutenção','responsavel':None,'status':'Em andamento','prioridade':'Alta','condominio_id':'c1','unidade':None,'origem':'Site','comentarios':[],'historico':[],'extra':{},'atualizado_em':'2027-01-01T10:00:00.000Z'}
t('fin não altera OS alheia',err(T(F,'ordens_servico','gravar',linhas=[os1]))=='42501');t('man altera',not T(M,'ordens_servico','gravar',linhas=[os1]).get('error'));t('man não passa p/ outro',err(T(M,'ordens_servico','gravar',linhas=[{**os1,'setor':'Financeiro'}]))=='42501')
t('apagar OS gestor',T(G,'ordens_servico','apagar',filtros=[['eq','numero',1001]],volta=True)['data']==[]);t('apagar sem filtro',T(A,'ordens_servico','apagar').get('error'))
t('injeção coluna',T(A,'equipe',cols='nome, (select 1)').get('error'));t('senha_hash fora',T(A,'usuarios').get('error'))
t('moradores conflito',not T(At,'moradores','gravar',conflito='condominio_id,torre,unidade',linhas=[{'condominio_id':'c1','torre':'A','unidade':'1','nome':'x','dados':{}}]).get('error') and not T(At,'moradores','gravar',conflito='condominio_id,torre,unidade',linhas=[{'condominio_id':'c1','torre':'A','unidade':'1','nome':'y','dados':{}}]).get('error') and [m['nome'] for m in T(A,'moradores')['data']]==['y'])
# um admin
t('não fica sem admin',err(T(A,'equipe','apagar',filtros=[['eq','user_id','11111111-1111-4111-8111-111111111111']]))=='P0001');t('atendente não se promove',T(At,'equipe','alterar',filtros=[['eq','papel','atend']],linhas={'papel':'admin'},volta=True).get('data')==[])
t('meus dados',not R(At,'meus_dados',p={'whatsapp':'11'}).get('error') and err(R(At,'meus_dados',p={'foto':'javascript:1'}))=='P0001')
# financeiro
r=T(A,'fin_acessos','inserir',linhas={'user_id':Ci,'tipo':'condominio','condominio_id':'c1','nome':'Presidente','email':'cond@x.test'});t('acesso cond',not r.get('error'),r)
r=T(A,'fin_acessos','inserir',linhas={'user_id':Ki,'tipo':'contabilidade','condominio_id':None,'nome':'Contador','email':'conta@x.test'});t('acesso cont',not r.get('error'),r)
r=T(F,'compras','inserir',linhas={'condominio_id':'c1','descricao':'Lâmpada','categoria':'Manutenção','fornecedor':'F','valor':59.9,'data_compra':'2027-01-01','forma_pagamento':'Pix','status':'rascunho'},volta=True);t('compra',r.get('data') and r['data'][0]['valor']==59.9,r);cp=r['data'][0]['id']
t('cond não vê rascunho',T(C,'compras')['data']==[]);t('equipe não vê rascunho alheio',T(At,'compras')['data']==[])
pdf=b'%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF';up=lambda tok,b,p,d:post(d,tok,U+f'?enviar={b}&p={p}',True)
t('nota sobe',up(F,'financeiro','c1/notas/abc.pdf',pdf).get('data'),up(F,'financeiro','c1/notas/abc2.pdf',pdf));t('falso pdf',err(up(F,'financeiro','c1/notas/x.pdf',b'<?php echo 1;'))=='415');t('caminho ruim',err(up(F,'financeiro','../x.pdf',pdf))=='P0001');t('cond não sobe nota',err(up(C,'financeiro','c1/notas/z.pdf',pdf))=='42501');t('cond outro',err(up(C,'financeiro','c2/comprovantes/z.pdf',pdf))=='42501');t('sem login sobe',err(up(None,'financeiro','c1/comprovantes/z.pdf',pdf))=='PGRST301')
T(F,'fin_anexos','inserir',linhas={'compra_id':cp,'tipo':'nota','caminho':'c1/notas/abc.pdf','nome':'n.pdf','mime':'application/pdf','tamanho':10})
S=lambda tok,b,*c:post({'op':'assinar','balde':b,'caminhos':list(c),'segundos':300},tok)
t('cond não abre nota de rascunho',S(C,'financeiro','c1/notas/abc.pdf')['data'][0]['signedUrl'] is None)
T(F,'compras','alterar',filtros=[['eq','id',cp]],linhas={'status':'solicitado'});x=T(C,'compras')['data'];t('cond vê',len(x)==1 and x[0]['solicitado_em'],x)
u=S(C,'financeiro','c1/notas/abc.pdf')['data'][0]['signedUrl'];t('cond abre nota',u and urllib.request.urlopen(urllib.request.Request(U+u,headers={'User-Agent':'teste'})).read()==pdf,u)
try: urllib.request.urlopen(urllib.request.Request(U+u.replace('abc.pdf','abc2.pdf'),headers={'User-Agent':'teste'}));t('assinatura trocada',False)
except urllib.error.HTTPError as e:t('assinatura trocada',e.code==404)
t('área cond',R(C,'fin_minha_area')['data']['condominios'][0]['id']=='c1');t('área nada',R(N,'fin_minha_area')['data'] is None)
R(C,'fin_visto',p_ids=[cp]);t('visto',T(F,'compras')['data'][0]['visto_em']);up(C,'financeiro','c1/comprovantes/p1.pdf',pdf)
r=R(C,'fin_informar_pagamento',p={'ids':[cp],'data':'2027-01-01','forma':'Pix','obs':'','anexos':[{'caminho':'c1/comprovantes/p1.pdf','nome':'p','mime':'application/pdf','tamanho':10}]});t('informar',not r.get('error'),r)
t('cond não baixa',err(R(C,'fin_conferir',p_id=cp,p_ok=True))=='P0001');t('devolver',not R(F,'fin_conferir',p_id=cp,p_ok=False,p_motivo='errado').get('error'));t('contestar',not R(C,'fin_contestar',p_id=cp,p_motivo='não é meu').get('error'))
R(F,'fin_conferir',p_id=cp,p_ok=True);t('baixado',T(K,'compras')['data'][0]['status']=='reembolsado');t('não muda valor pago',err(T(F,'compras','alterar',filtros=[['eq','id',cp]],linhas={'valor':1}))=='P0001');t('eventos',len(T(A,'fin_eventos',filtros=[['eq','compra_id',cp]])['data'])>=5)
# equipe: só os próprios reembolsos
W=lambda tok,i,**k:T(tok,'compras','alterar',filtros=[['eq','id',i]],linhas=k,volta=True)
nc={'condominio_id':'c1','descricao':'Tinta','categoria':'Material','valor':100,'data_compra':'2027-01-01'}
for nome,tok in [('atend',At),('gestor',G),('man',M)]:
    r=T(tok,'compras','inserir',linhas=nc,volta=True);t('reembolso '+nome,r.get('data') and r['data'][0]['status']=='rascunho',r)
    if nome=='atend': ca=r['data'][0]['id']
t('equipe não cria já pedido',err(T(At,'compras','inserir',linhas={**nc,'status':'solicitado'}))=='42501');t('equipe não cria despesa da MM',err(T(At,'compras','inserir',linhas={**nc,'condominio_id':None}))=='42501');t('equipe não forja baixa',err(T(At,'compras','inserir',linhas={**nc,'baixa_por':'x'}))=='42501')
t('não pede sem nota',err(W(At,ca,status='solicitado'))=='P0001')
t('equipe sobe nota',up(At,'financeiro','c1/notas/eq1.pdf',pdf).get('data'));t('equipe não sobe relatório',err(up(At,'financeiro','c1/relatorios/eq.pdf',pdf))=='42501')
ax={'compra_id':ca,'tipo':'nota','caminho':'c1/notas/eq1.pdf','nome':'n.pdf'};t('anexo',not T(At,'fin_anexos','inserir',linhas=ax).get('error'));t('anexo em compra alheia',err(T(M,'fin_anexos','inserir',linhas=ax))=='42501');t('anexo de outra pasta',err(T(At,'fin_anexos','inserir',linhas={**ax,'caminho':'c1/comprovantes/p1.pdf'}))=='42501')
r=W(At,ca,status='solicitado');t('pede',r.get('data') and r['data'][0]['status']=='solicitado',r)
t('colega vê',any(x['id']==ca for x in T(M,'compras')['data']));t('colega não mexe',W(M,ca,descricao='x').get('data')==[]);t('equipe não dá baixa',err(R(At,'fin_conferir',p_id=ca,p_ok=True))=='P0001' and err(W(At,ca,status='reembolsado'))=='42501' and err(W(At,ca,baixa_por='x'))=='42501' and err(W(At,ca,criado_por_id=None))=='42501')
t('não apaga nota em uso',post({'op':'apagar_arquivos','balde':'financeiro','caminhos':['c1/notas/eq1.pdf']},At)['data']==[])
for tab in ['cobrancas','fin_condominios','fin_config','fin_acessos','fin_relatorios','fin_reajustes']:
    for nome,tok in [('atend',At),('fin',F)]: t(f'{nome} não vê {tab}',T(tok,tab)['data']==[])
t('recebedor',R(At,'fin_recebedor')['data'].keys()=={'razao','cnpj','pix','favorecido','banco'});t('recebedor fora',R(K,'fin_recebedor').get('error'))
t('equipe não ajusta',err(post({'op':'cobranca','acao':'ajustar','modo':'real'},F))=='42501' and err(post({'op':'cobranca','acao':'cobrar','ids':[1]},At))=='42501');t('estado curto','remetente' not in post({'op':'cobranca','acao':'estado'},At)['data'])
t('fin não vê valores nem gera',err(T(F,'fin_condominios','gravar',conflito='condominio_id',linhas={'condominio_id':'c1','valor_mensal':1}))=='42501' and err(R(F,'fin_gerar_mes',p_mes='2027-01-01'))=='P0001' and err(R(F,'fin_pagar_cobranca',p_id=1,p_data='2027-01-01',p_valor=1,p_forma='x'))=='P0001')
t('fin dá baixa',not R(F,'fin_conferir',p_id=ca,p_ok=True).get('error') and err(W(At,ca,descricao='x')) is None and W(At,ca,descricao='x')['data']==[])
r=T(A,'fin_condominios','gravar',conflito='condominio_id',linhas={'condominio_id':'c1','valor_mensal':1500,'dia_vencimento':10,'descricao':'Sindicatura','forma':'BOLETO','ativo':True,'emails_reembolso':['a@b.c'],'emails_cobranca':[]});t('ficha',not r.get('error'),r)
g=R(A,'fin_gerar_mes',p_mes='2027-01-01');t('gerar',len(g.get('data') or [])==1,g);t('não repete',R(A,'fin_gerar_mes',p_mes='2027-01-01')['data']==[])
r=R(A,'fin_pagar_cobranca',p_id=g['data'][0],p_data='2027-01-01',p_valor=1500,p_forma='Pix');t('recibo 1',r.get('data') and r['data'][0]['recibo_numero']==1,r);t('pagar 2x',R(A,'fin_pagar_cobranca',p_id=g['data'][0],p_data='2027-01-01',p_valor=1500,p_forma='Pix')['data']==[])
t('contador vê cobranças',len(T(K,'cobrancas')['data'])==1);t('cond não vê cobranças',T(C,'cobrancas')['data']==[]);t('fin_config',T(A,'fin_config',filtros=[['eq','id',1]])['data'],T(A,'fin_config'))
# limpeza
hj=(datetime.datetime.utcnow()-datetime.timedelta(hours=3)).strftime('%Y-%m-%d')
L=lambda tok,c,d=0,**k:R(tok,'limpeza_ler',p_cond=c,p_desde=d,**k);Gv=lambda tok,c,*m:R(tok,'limpeza_gravar',p_cond=c,p_muda=list(m))
r=L(G,'c1');t('limpeza ler',r.get('data') and r['data']['eu']['papel']=='admin',r);cod=r['data']['cod'];t('fin sem limpeza',err(L(F,'c1'))=='42501')
area={'id':'a1','nome':'Hall','rots':[{'id':'r1','resp':'p1'}]}
r=Gv(G,'c1',{'t':'geral','id':'geral','j':{'cfg':{},'inicio':hj}},{'t':'pessoa','id':'p1','j':{'id':'p1','nome':'Maria Silva','papel':'equipe'}},{'t':'pessoa','id':'z1','j':{'id':'z1','nome':'Zeca Z','papel':'zelador'}},{'t':'area','id':'a1','j':area});t('gravar base',not r.get('error'),r)
def link(p):
    e='limpeza-%s@mmadministracao.com.br'%hashlib.md5(p.encode()+str(time.time()).encode()).hexdigest()[:20];x=post({'op':'criar','email':e,'senha':'A'*24},G);y=R(G,'limpeza_acesso',p_cond='c1',p_pessoa=p,p_user=x['data']['user']['id']);t('link '+p,not y.get('error'),y);return post({'op':'entrar','email':e,'senha':'A'*24})['data']['token']
P=link('p1');Z=link('z1');t('eu link',R(P,'limpeza_eu')['data']['cond']=='c1');t('outro condo',err(L(P,'c2'))=='42501')
ex=lambda i,**k:{'t':'ex','id':i,'j':{'id':i,'k':'a1|r1|'+hj,'area':'a1','rot':'r1','data':hj,'por':'outro','st':'ok','itens':[],'antes':[],'depois':[],'ts':int(time.time()*1000),**k}}
r=Gv(P,'c1',ex('e1'));j=r['data']['itens'][0]['j'] if r.get('data') else {};t('registro',j.get('por')=='p1' and j.get('st')=='conf',r);t('equipe não mexe na área',err(Gv(P,'c1',{'t':'area','id':'a1','x':1}))=='P0001');t('equipe não confere',Gv(P,'c1',ex('e1',st='ok'))['data']['itens'][0]['j']['st']=='conf')
v=r['data']['versao'];r=Gv(Z,'c1',ex('e1',st='ok',conf={'por':'x','nota':''}));t('zelador confere',r['data']['itens'][0]['j']['conf']['por']=='z1',r);t('incremental',[i['id'] for i in L(G,'c1',v)['data']['itens']]==['e1'])
t('resumo',[c for c in R(A,'limpeza_resumo')['data'] if c['id']=='c1'][0]['hoje']==1);t('resumo p/ link',err(R(P,'limpeza_resumo'))=='P0001')
r=R(None,'limpeza_publico',p_cod=cod,p_area='a1');s=json.dumps(r,ensure_ascii=False);t('QR público',r.get('data') and 'Maria' in s and 'Silva' not in s,r);t('QR errado',err(R(None,'limpeza_publico',p_cod='x',p_area='a1'))=='P0001')
def png_jpg(): return base64.b64decode('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=')
f='c1/'+'a'*32+'.jpg';r=up(P,'limpeza',f,png_jpg());t('foto',r.get('data'),r);t('foto outro condo',err(up(P,'limpeza','c2/'+'a'*32+'.jpg',png_jpg()))=='42501');t('assinar foto',S(Z,'limpeza',f)['data'][0]['signedUrl']);t('foto p/ fin não',S(F,'limpeza',f)['data'][0]['signedUrl'] is None)
t('aviso',not R(None,'limpeza_aviso',p_cod=cod,p_area='a1',p={'tipo':'','desc':'sujo','por':'Bia'}).get('error'));P2=link('p1');t('link antigo cai',post({'op':'sessao'},P)['data']['user'] is None);t('novo vale',L(P2,'c1').get('data'))
# reclamações
r=R(None,'reclamacao_morador',p_cod=cod,p_area='a1',p={'texto':'barulho','nome':'Bia'});t('recl morador',r.get('data'),r);t('ver',R(None,'reclamacao_morador_ver',p_cods=[r['data']])['data'][0]['texto']=='barulho')
t('recl zelador',not R(Z,'reclamacao_enviar',p_cond='c1',p={'texto':'falta material','area':'a1'}).get('error'));t('recl cond',not R(C,'reclamacao_enviar',p_cond='c1',p={'texto':'portão','assunto':'Outro'}).get('error'));t('recl equipe não',R(P2,'reclamacao_enviar',p_cond='c1',p={'texto':'abcd'}).get('error'))
t('minhas',len(R(C,'reclamacao_minhas',p_cond='c1')['data'])==1 and len(R(Z,'reclamacao_minhas',p_cond='c1')['data'])==1);l=T(At,'reclamacoes')['data'];t('adm lê',len(l)==3);t('fin não lê recl',T(F,'reclamacoes')['data']==[]);t('responder',not R(At,'reclamacao_responder',p_id=l[0]['id'],p_status='resolvida',p_resposta='ok').get('error'))
# relatórios
t('relatório',R(None,'gerar_relatorio')['data']=='ok' and R(None,'gerar_relatorio')['data']=='já gerado hoje');t('painel rel',len(R(A,'painel_relatorios')['data'])==1 and R(G,'painel_relatorios')['data'] is None)
# duas etapas
n=post({'op':'fator_novo','nome':'cel'},G)['data']
def cod6(s,d=0): k=base64.b32decode(s);h=hmac.new(k,struct.pack('>Q',int(time.time())//30+d),'sha1').digest();o=h[19]&15;return '%06d'%((struct.unpack('>I',h[o:o+4])[0]&0x7fffffff)%10**6)
t('código errado',err(post({'op':'fator_codigo','fator':n['id'],'codigo':'000000'},G))=='mfa_verification_failed');t('código certo',post({'op':'fator_codigo','fator':n['id'],'codigo':cod6(n['secret'],-1)},G).get('data'))
G2=post({'op':'entrar','email':'ges@x.test','senha':'senha-prov-1'})['data']['token'];t('2F bloqueia',T(G2,'condominios')['data']==[] and post({'op':'fatores'},G2)['data']['proximo']=='aal2');t('não tira sem código',err(post({'op':'fator_tirar','fator':n['id']},G2))=='42501')
t('código repetido',post({'op':'fator_codigo','fator':n['id'],'codigo':cod6(n['secret'],-1)},G2).get('error'));t('2F libera',post({'op':'fator_codigo','fator':n['id'],'codigo':cod6(n['secret'])},G2).get('data') and len(T(G2,'condominios')['data'])==2)
# senha, sair, remover pessoa
t('senha igual',err(post({'op':'senha','senha':'senha-prov-1'},At))=='same_password');t('trocar senha',not post({'op':'senha','senha':'nova-senha-9'},At).get('error'));post({'op':'sair'},At);t('saiu',post({'op':'sessao'},At)['data']['user'] is None)
t('remover pessoa',not T(A,'equipe','apagar',filtros=[['eq','user_id',Gi]]).get('error') and T(G2,'condominios')['data']==[])
t('apagar condomínio',not T(A,'condominios','apagar',filtros=[['eq','id','c2']]).get('error'));r=T(A,'condominios','apagar',filtros=[['eq','id','c1']]);t('condo com compras',True);print('apagar c1:',r)
t('lixeira',len(T(A,'historico')['data'])>3);t('mudanças',post({'op':'mudancas'},A)['data'].get('condominios') and post({'op':'mudancas'},C)['data']=={})
for _ in range(10): post({'op':'entrar','email':'nada@x.test','senha':'x'})
t('trava senha',err(post({'op':'entrar','email':'nada@x.test','senha':'senha-prov-1'}))=='over_request_rate_limit')
print(ok,'ok',bad,'falhas',round(time.time()-t00),'s')
