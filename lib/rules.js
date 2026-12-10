/* NEXTMOOV Data Manager : règles de tri partagées (serveur et navigateur).
   Un seul fichier pour que l'import serveur et l'interface donnent exactement le même résultat. */
(function (root) {
'use strict';
const strip=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/æ/g,'ae').replace(/ø/g,'oe').replace(/ß/g,'ss').replace(/\s+/g,' ').trim();
/* ---------- Nomenclatures et règles (phase 3, sans IA) ---------- */
const FUNCS=['Président','Vice-président','Directeur sportif','Responsable sportif','Responsable technique','Responsable de la formation',"Responsable de l'école de football",'Responsable jeunes','Responsable de catégorie','Entraîneur','Responsable administratif','Secrétaire','Recruteur','Autre fonction','Fonction inconnue'];
const CATS=['Équipe première / Senior','Réserve','U23','U19','U18','U17','U16','U15','U14','École de foot','Féminines','Formation','Toutes catégories','Non déterminé'];
const KEY=new Set(['Directeur sportif','Responsable sportif','Responsable technique','Responsable de la formation',"Responsable de l'école de football",'Responsable jeunes','Responsable de catégorie','Entraîneur','Recruteur']);
const BOARD=new Set(['Président','Vice-président','Secrétaire','Responsable administratif']);
const CLUBWIDE=new Set(['Président','Vice-président','Directeur sportif','Responsable administratif','Secrétaire','Recruteur','Responsable sportif','Responsable technique']);
const FN_RULES=[
 [/^(contact du club|personne de contact|contact|telefono|telephone|tel|ansprechpartner\w*|kontaktperson|geschaftsstelle|kontor|sekretariat|clubs? professionnels?|contact referent tournois|responsable|n\/?a|-+|\?|inconnu)$/,'Fonction inconnue','contact générique'],
 [/vice[- ]?pres|\bvp\b|naestformand|stellv\w* vorsitz|vizeprasident|vicepresident/,'Vice-président','vice-président'],
 [/\bpresident|\bvoorzitter|\bprasident|\bvorsitzende|^formand\b|^1\. vorsitz/,'Président','président / Vorsitzender / formand'],
 [/direct\w* (du |de la )?sporti|direction sportive|director deportivo|direccion deportiva|diretor desportivo|direttore sportivo|sporting director|sportdirek|sportschef|sportlicher leiter|sportchef|teknisk direktort/,'Directeur sportif','directeur / direction sportive'],
 [/abteilungsleit|fussballabteilung|resp\w*\.? sporti|pole competition|coordinat\w* sporti|coordinador deportivo/,'Responsable sportif','responsable sportif'],
 [/(jugend|ung|assistent|assistant|chef|co-?|torwart|maal\w*|hjaelpe|keeper)?(trainer|traener|coach)\b|^coach\b/,'Entraîneur','entraîneur (trainer / træner)'],
 [/technique des jeunes|responsables? (des )?jeunes|\bjeunes\b|cantera|futbol base|giovanil|jeugd|youth|jugendleit|jugendkoord|jugendwart|nachwuchs|ungdomsformand|ungdomsansvarlig|ungdomschef|bornekoord|boernekoord/,'Responsable jeunes','jeunes / cantera'],
 [/ecole de foot|\bpef\b|\befoot|escuela de futbol|escola de futebol|scuola calcio/,"Responsable de l'école de football",'école de foot / PEF'],
 [/pedagog|formation|formacao|academ/,'Responsable de la formation','formation / académie'],
 [/entraineu|educat|coach|entrenador|treinador|allenator|\btrainer\b|manager seniors|gardiens/,'Entraîneur','entraîneur / éducateur'],
 [/^equipe\b|^team (u|sub)\d|holdleder|holdansvarlig|betreuer|mannschaftsverantw|teamleder|teammanager/,'Responsable de catégorie','contact d\'équipe'],
 [/\b(responsable|resp\.?|referente?|dirigeante?|coordinat\w*|coordinador|contact|delegue)\b\.?\s+(des\s+|de la\s+)?(u|sub)[\s-]?\d|responsable de (la )?categorie|responsable (seniors|foot a 11)|pole feminin|football feminin|contact des equipes|coordinat\w* (football|alevin|benjamin)|dirigeante? (seniors|veterans)/,'Responsable de catégorie','responsable de catégorie'],
 [/techni|\bdtn\b/,'Responsable technique','technique'],
 [/secret|segret|sekret|correspondant qualifie|schriftfuhr/,'Secrétaire','secrétariat / correspondant qualifié'],
 [/administrati|direction generale|directeur general|^direction$|gerencia|general manager|geschaftsfuhr|direktor\b|klubchef|klubdirektor/,'Responsable administratif','direction / administratif'],
 [/recrut|scout|ojeador|osservator|olheiro|kaderplan|talentspejder|talentchef/,'Recruteur','recrutement']
];
const LOWREL=/veteran|futsal|sport adapte|tournoi|commission|sponsor|partenaire|boutique|location|kassenwart|kasserer|schatzmeist|tresorier|schiedsrichter|dommer|arbitre|diversitat|inklusion|ehrenamt|fanbeauftrag/;
/* Pages hors cible : fan-clubs, offres d'emploi, location de salles, boutique. */
const OFFSRC=/fan-?club|\/fans?\/|viola-club|supporter|tifos|stellenaus|karriere|\/jobs?\b|vermietung|udlejning|\/shop\b|fanshop|rabauken|mitgliedschaft/;
const EM_HINT=[[/vicepresiden/,'Vice-président'],[/presiden/,'Président'],[/direcciondeportiva|direccion\.?deportiva|^dd$|directeur\.?sportif/,'Directeur sportif'],[/coordinac|coordinador|competicion|competition/,'Responsable sportif'],[/ecoledefoot|^ecole|escuela|eskola|escola|^efoot/,"Responsable de l'école de football"],[/cantera|futbolbase|futbol\.?base|jeunes|academy|academia/,'Responsable jeunes'],[/feminin|femenin|^u\d{1,2}$|f\d{1,2}$/,'Responsable de catégorie'],[/secreta|oficina|^cq$/,'Secrétaire'],[/administra|gerencia|finanzas|^admin/,'Responsable administratif']];
function normFn(raw,nom){
 const t=strip(String(raw||'').split('·')[0]).replace(/\(.*?\)/g,'').trim();
 if(!t) return {fn:'Fonction inconnue',rule:'libellé vide'};
 if(nom&&t===strip(nom)) return {fn:'Fonction inconnue',rule:'le libellé est un nom'};
 for(const [re,fn,rule] of FN_RULES) if(re.test(t)) return {fn,rule};
 return {fn:'Autre fonction',rule:'hors nomenclature'};
}
function catFrom(t){
 if(/femin|femen|filles|\bu ?\d{1,2}f\b|seniors? f\b|ladies|women|damen/.test(t)) return ['Féminines','mot-clé féminines'];
 const m=t.match(/(?:\bu|\bsub|\bunder|\bmoins de)[\s-]?(\d{1,2})(?!\d)/);
 if(m){const n=+m[1];
  if([23,19,18,17,16,15,14].includes(n)) return ['U'+n,'« U'+n+' »'];
  if(n<14&&n>=5) return ['École de foot','U'+n+' : sous U14, rangé en École de foot'];}
 if(/prebenjam|benjam|alevin|futbol (a )?[78]\b|football a [78]\b|ecole de foot|\beff\b|\bpef\b/.test(t)) return ['École de foot','mot-clé école de foot / foot à 7-8'];
 if(/infantil/.test(t)) return ['U14','infantil ≈ U14'];
 if(/cadete/.test(t)) return ['U16','cadete ≈ U16'];
 if(/juvenil/.test(t)) return ['U19','juvenil ≈ U19'];
 if(/seniors? [bcd]\b|seniors? m[2-9]\b|reserve|\bequipe b\b|filial/.test(t)) return ['Réserve','équipe B, C ou D'];
 if(/senior|equipe premiere|first team|primer equipo|prima squadra|national \d|\bn[123]\b/.test(t)) return ['Équipe première / Senior','mot-clé seniors'];
 if(/formation|academ|cantera|futbol base|giovanil|jeugd|youth|jeunes|primavera|formacao/.test(t)) return ['Formation','mot-clé formation / jeunes'];
 return null;
}
function normCat(raw,fn,source,nom){
 const r=catFrom(strip(raw).replace(/[-_\/]+/g,' '));
 if(r) return [r[0],'Libellé de fonction : '+r[1]];
 if(CLUBWIDE.has(fn)) return ['Toutes catégories',"Fonction à l'échelle du club"];
 const src=String(source||'');
 if(src&&!/championnat|coupe|amical|\/match/.test(src)){let path=src;try{path=decodeURIComponent(new URL(src).pathname);}catch(e){}
  const u=catFrom(strip(path).replace(/[-_\/.]+/g,' '));if(u) return [u[0],"Indice dans l'URL source : "+u[1]];}
 if(fn==='Fonction inconnue'&&!nom) return ['Toutes catégories','Contact général du club'];
 return ['Non déterminé','Aucun indice de catégorie'];
}
const EM=/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const WEBMAIL=/^(gmail|hotmail|yahoo|outlook|live|orange|wanadoo|free|sfr|laposte|bbox|icloud|msn|aol|telenet|skynet|proximus|gmx|neuf|club-internet)$/;
const RE_HORSFOOT=/golf|tanz|dance|radsport|bowling|handball|kickern|triathlon|dart|goalball|schwimm|leichtathlet|tischtennis|basketball|volleyball|hockey|segeln|rudern|kanu|reit|fechten|boxen|karate|fitness|svoemning|haandbold|gymnastik|padel|escalade|judo|yoga|tennis|pilates|gym|natation|danse|stretching|badminton|baseball|athleti|capoeira|aikido|aikibudo|muscu|volley|basket|\bhand\b|rugby|roller|escrime|moto|cirque|archers|vietvodao|quads|sgsgr|mercredi|^(bach|eso|primaria|rutas|comedor)$/;
const RE_HORSCIBLE=/^personal$|^hr$|^jobs?$|bewerbung|karriere|stellen|multisport|omnisport|sportadapt|ticket|abonad|socios|boutique|shop|tienda|peny|infiltrats|estoiks|plantats|communication|comunica|presse|prensa|marketing|sponsor|partenaire|verhuur|^location|^support/;
const RE_ROLE=/presiden|secreta|oficina|administra|gerencia|finanzas|direcciondeportiva|coordinac|coordinador|competicion|cantera|futbolbase|ecole|escuela|eskola|academy|feminin|femenin|^u\d{1,2}$|^dd$|^cq$|direction|jeunes|^n?f\d{1,2}$|^cantera\d/;
const RE_GENERIC=/^(info|infos|infoweb|informacion|contact|contacto|contacte|club|accueil|office|hello|bonjour|mail|foot|football|futbol|bureau|reception|general|geral)\b/;
const STOPW=new Set(['club','football','futbol','futbol','sport','sports','union','saint','sainte','deportivo','esportiu','olympique','racing','association','athletic','atletico','real','royal','stade','entente','fundacio','academia','grand','ouest']);
const sld=h=>{const p=String(h||'').toLowerCase().replace(/^www\./,'').split('.');return p.length>1?p[p.length-2]:p[0];};
function classifyEmail(em,club,source,nom){
 const [loc,dom]=em.toLowerCase().split('@');const l=strip(loc),d=sld(dom);
 let host='';try{host=new URL(source).hostname;}catch(e){}
 const official=!WEBMAIL.test(d)&&!!host&&sld(host)===d;
 const nameMatch=!!nom&&strip(nom).split(/[\s-]+/).filter(x=>x.length>=3).some(x=>l.includes(x));
 if(RE_HORSFOOT.test(l)||RE_HORSFOOT.test(String(dom||'').toLowerCase())) return {etype:'hors football',official,nameMatch};
 if(RE_HORSCIBLE.test(l)) return {etype:'hors cible',official,nameMatch};
 if(nameMatch) return {etype:'nominatif',official,nameMatch};
 if(RE_ROLE.test(l)) return {etype:'fonction',official,nameMatch};
 if(RE_GENERIC.test(l)) return {etype:'générique',official,nameMatch};
 const toks=strip(club).split(/[^a-z0-9]+/).filter(x=>x.length>=4&&!STOPW.has(x));const lc=l.replace(/[^a-z]/g,'');
 if(toks.some(x=>lc.includes(x))||(!WEBMAIL.test(d)&&d.length>=4&&(lc.includes(d)||d.includes(lc)))) return {etype:'générique',official:true,nameMatch};
 return {etype:nom||/^[a-z]{3,}[._-][a-z]{3,}\d*$/.test(l)?'nominatif':'non rattachée',official,nameMatch};
}
function phoneType(ph){let d=ph.replace(/\D/g,'');if(d.startsWith('00'))d=d.slice(2);if(/^33[1-9]\d{8}$/.test(d))d='0'+d.slice(2);
 if(/(\d)\1{6,}/.test(d)||/^0([67])00\1(?:0)/.test(d)) return 'factice';
 if(/^0[67]\d{8}$/.test(d)) return 'mobile FR';
 if(/^0[1-59]\d{8}$/.test(d)) return 'fixe FR';
 if(/^34[67]\d{8}$/.test(d)) return 'mobile ES';
 if(/^34[89]\d{8}$/.test(d)) return 'fixe ES';
 if(/^491[5-7]\d{7,10}$/.test(d)) return 'mobile DE';
 if(/^49[2-9]\d{5,11}$/.test(d)) return 'fixe DE';
 if(/^393\d{8,9}$/.test(d)) return 'mobile IT';
 if(/^390\d{5,10}$/.test(d)) return 'fixe IT';
 if(/^417[5-9]\d{7}$/.test(d)) return 'mobile CH';
 if(/^41[2-6]\d{7,8}$/.test(d)) return 'fixe CH';
 if(/^32[1-35-9]\d{6,7}$/.test(d)) return 'fixe BE';
 if(/^324\d{8}$/.test(d)) return 'mobile BE';
 if(d.length>=9&&d.length<=15) return 'international';
 return 'format douteux';}
function parseContact(text){
 const s=String(text||'');
 const em=(s.match(EM)||[''])[0];
 const bad=!em&&/@/.test(s)?(s.match(/\S*@\S*/)||[''])[0]:'';
 const rest=s.replace(EM,' ').replace(/\S*@\S*/g,' ');
 const pm=rest.match(/(?:\+|00)?\d[\d\s.\-\/()]{6,}\d/);
 const phone=pm?pm[0].trim():'';
 return {email:em,bad,phone,ptype:phone?phoneType(phone):''};
}
const GOODPH=new Set(['mobile FR','mobile ES','mobile BE','mobile DE','mobile IT','mobile CH']);
/* Fonctions que NextMoov refuse de publier, même avec « oui » (règles d'import NextMoov du 2026-12-10). */
const NOPUB=/tresori|kassenwart|kasserer|schatzmeist|billetter|ticket|boutique|fanshop|partenariat|sponsor|communication|kommunikation|presse|arbitr|schiedsrichter|dommer/;
function qualify(c){
 const why=[];let s=10;const hard=c.etype==='hors football'||c.ptype==='factice';
 if(c.fn==='Fonction inconnue') why.push(['−','Fonction non précisée ('+(c.fnRaw||'vide')+')']);
 else if(c.fn==='Autre fonction'){s+=5;why.push(['~','Libellé « '+c.fnRaw+' » hors nomenclature']);}
 else if(KEY.has(c.fn)){s+=25;why.push(['+',c.fn+' : fonction utile au recrutement (règle '+c.fnRule+')']);}
 else {s+=18;why.push(['+',c.fn+' : dirigeant du club (règle '+c.fnRule+')']);}
 c.lowRel=!KEY.has(c.fn)&&!BOARD.has(c.fn)&&LOWREL.test(strip(c.fnRaw));
 if(c.lowRel){s-=15;why.push(['−','Domaine hors cible Nextmoov (vétérans, trésorerie, arbitrage…)']);}
 let srcPath='';try{srcPath=decodeURIComponent(new URL(c.source).pathname).toLowerCase();}catch(e){srcPath=String(c.source||'').toLowerCase();}
 if(OFFSRC.test(srcPath)){c.lowRel=true;s-=30;why.push(['−','Page source hors cible (fan-club, offre d\'emploi, location, boutique)']);}
 else if(/kontakt|contact|ansprechpartner|staff|trainer|traener|organigram|vorstand|bestyrelse|holdene|mannschaft|equipe|organigrama|organigramma/.test(srcPath)&&!c.lowRel){s+=5;why.push(['+','Trouvé sur une page de contacts ou d\'équipe du club']);}
 const E={nominatif:[30,'+','Email nominatif'],fonction:[25,'+','Email de fonction (boîte dédiée à un rôle)'],'générique':[18,'~','Email général du club'],'non rattachée':[25,'~','Email sans nom rattaché (personnel ou club, à confirmer)'],'hors cible':[-30,'−','Boîte hors cible (billetterie, abonnés, communication…)'],'hors football':[-60,'−','Adresse d\'une autre section sportive ou hors football']};
 if(c.email&&E[c.etype]){const [v,sg,t]=E[c.etype];s+=v;why.push([sg,t+' : '+c.email]);}
 else if(c.bad){s-=15;why.push(['−','Email mal formé : '+c.bad]);}
 if(c.email&&c.official&&c.etype!=='hors football'){s+=8;why.push(['+','Domaine identique au site du club']);}
 if(c.nameMatch){s+=5;why.push(['+',"L'email reprend le nom du contact"]);}
 if(c.phone){if(c.ptype==='factice'){s-=40;why.push(['−','Numéro factice ou masqué (suite répétée, ou 06 00 60 / 07 00 70 des pages de match footeo)']);}
  else if(GOODPH.has(c.ptype)){s+=28;why.push(['+','Téléphone '+c.ptype]);}
  else if(c.ptype==='format douteux'){s+=5;why.push(['~','Téléphone au format douteux']);}
  else {s+=18;why.push(['+','Téléphone '+c.ptype]);}}
 if(!c.email&&!c.phone&&!c.bad) why.push(['−','Aucune coordonnée']);
 let aiOff=false;
 if(c.aiDone){
  if(c.aiError) why.push(['i','IA : page non lue ('+String(c.aiError).slice(0,120)+')']);
  else if(c.aiFootball===false){aiOff=true;why.push(['−','IA : hors football ou hors cible'+(c.aiEvidence?' (« '+c.aiEvidence+' »)':'')]);}
  else if(c.aiEvidence){if((c.aiConfidence||0)>=70)s+=8;why.push(['+','IA ('+(c.aiConfidence||0)+'/100) : « '+c.aiEvidence+' »']);}
  else why.push(['~','IA : la page ne précise pas la fonction de ce contact']);
 }
 if(c.srchDone){
  if(c.srchError) why.push(['i','Recherche internet : '+String(c.srchError).slice(0,140)]);
  else if(c.srchFootball===false){aiOff=true;why.push(['−','Recherche internet : hors football ou hors cible'+(c.srchEvidence?' (« '+c.srchEvidence+' »)':'')+(c.srchSource?' · '+c.srchSource:'')]);}
  else if(c.srchEvidence){if((c.srchConfidence||0)>=70)s+=6;why.push(['+','Recherche internet ('+(c.srchConfidence||0)+'/100) : « '+c.srchEvidence+' » · '+c.srchSource]);}
  else why.push(['~','Recherche internet : rien de vérifiable trouvé']);
  if(c.srchEmail) why.push(['i','Email nominatif trouvé sur internet : '+c.srchEmail+' (source : '+c.srchSource+')']);
 }
 const w=c.nom.split(/\s+/).filter(Boolean).length;
 if(w>=2){s+=10;why.push(['+','Prénom et nom présents']);}else if(w===1){s+=4;why.push(['~','Nom incomplet']);}
 if(c.cat!=='Non déterminé'){s+=7;why.push(['+','Catégorie : '+c.cat]);}
 if(c.siblings>1) why.push(['i','Même personne sur '+c.siblings+' lignes : chaque coordonnée reste une ligne']);
 why.push(['i','Email et téléphone : format contrôlé, aucun test réel effectué']);
 /* Motif laissé par le moteur Nextmoov (« Site sans actualité depuis 2014… », « Doublon : aussi trouvé chez… ») : une décision humaine reste nécessaire. */
 /* NextMoov ne publie que les mobiles, et refuse certaines fonctions : la ligne serait refusée malgré un oui. */
 let nopub='';
 if(c.phone&&!c.email&&/^fixe/.test(c.ptype)) nopub='Numéro fixe : NextMoov ne publie que les mobiles';
 else if(!KEY.has(c.fn)&&!BOARD.has(c.fn)&&NOPUB.test(strip(c.fnRaw+' '+(c.aiEvidence||'')+' '+(c.srchEvidence||'')))) nopub='Fonction sans lien avec le recrutement (trésorerie, billetterie, boutique, partenariats, communication, arbitrage) : NextMoov la refuse';
 if(nopub) why.push(['−',nopub]);
 let hold=false;const mo=String(c.motif||'');
 if(mo){const y=(mo.match(/sans actualit\S*\s+depuis\s+(\d{4})/i)||[])[1];
  if(y&&+y<=new Date().getFullYear()-3){hold=true;why.push(['−','Motif Nextmoov : '+mo+' : à confirmer à la main']);}
  else if(/doublon|aussi trouv/i.test(mo)){hold=true;why.push(['−','Motif Nextmoov : '+mo+' : choisir le bon club à la main']);}
  else why.push(['·','Motif Nextmoov : '+mo]);}
 c.score=Math.max(0,Math.min(100,s));if(hard||aiOff)c.score=Math.min(c.score,15);if(hold)c.score=Math.min(c.score,69);if(nopub)c.score=Math.min(c.score,15);c.why=why;
 if(!c.manual) c.status=c.score>=70?'q':c.score>=40?'v':'r';
 c.needsAI=!hard&&!aiOff&&!c.aiDone&&!c.lowRel&&((c.fn==='Autre fonction')||(c.fn==='Fonction inconnue'&&!!c.nom)||(c.cat==='Non déterminé'&&KEY.has(c.fn)));
 c.webMail=!hard&&(KEY.has(c.fn)||BOARD.has(c.fn))&&!!c.nom&&c.etype!=='nominatif';
 c.webFn=!hard&&c.fn==='Fonction inconnue';
 c.webCat=!hard&&c.cat==='Non déterminé';
 c.webNone=!c.email&&!c.phone;
}


/* Clés de doublon : référence, email, numéro valide (jamais le nom seul). */
function keysOf(c){
 const k=[];
 if(c.ref) k.push(['r:'+c.ref,'même référence']);
 if(c.email) k.push(['e:'+c.email.toLowerCase(),'même email']);
 const d=String(c.phone||'').replace(/\D/g,'');
 if(c.phone&&c.ptype!=='factice'&&c.ptype!=='format douteux'&&d.length>=9) k.push(['p:'+d.slice(-9),'même numéro']);
 return k;
}
/* Construit un contact qualifié à partir d'une ligne déjà mise en correspondance (champs ref, club, pays, fonction, nom, contact, email, telephone, niveau, source, avis, valider, raw). */
/* Noms qui désignent un service et non une personne. */
const GENERIC_ANY=/\b(infotresen|anrufen|telefon|ansprechpartner|ansprechpartnerin|kontaktformular)\b/;
const GENERIC_NAME=/^(aktuelle|information|informationen|geschaftsstelle|infotresen|kontakt|kontor|sekretariat|verein|klubben|secretariat|accueil|segreteria|oficina|club)\b/;
/* La fonction est parfois écrite devant le prénom (« Cheftræner Daniel ») : on la sépare. */
function splitRoleFromName(nom){
 const t=nom.split(/\s+/).filter(Boolean);
 for(const k of [2,1]){if(t.length<=k)continue;const head=t.slice(0,k).join(' ');const f=normFn(head,'');
  if(f.fn!=='Fonction inconnue'&&f.fn!=='Autre fonction'||LOWREL.test(strip(head))) return {role:head,nom:t.slice(k).join(' ')};}
 return null;
}
function buildContact(r){
 const T=v=>String(v??'').trim();
 let nom=T(r.nom),fnRaw=T(r.fonction);
 const nn=strip(nom),cl=strip(T(r.club));
 if(GENERIC_NAME.test(nn)||GENERIC_ANY.test(nn)||(nn.length>=6&&/\s/.test(nn)&&cl.includes(nn))){nom='';if(!fnRaw)fnRaw='Contact du club';}
 if(!fnRaw&&nom){const sp=splitRoleFromName(nom);if(sp){fnRaw=sp.role;nom=sp.nom;}}
 const f=normFn(fnRaw,nom);
 const pc=parseContact([r.contact,r.email,r.telephone].filter(Boolean).join(' '));
 let niveau=T(r.niveau);if(!niveau&&fnRaw.includes('·'))niveau=fnRaw.split('·').slice(1).join('·').trim();
 const c={ref:T(r.ref),club:T(r.club),pays:T(r.pays),nom,fnRaw,fn:f.fn,fnRule:f.rule,email:pc.email,bad:pc.bad,phone:pc.phone,ptype:pc.ptype,niveau,source:T(r.source),avis:T(r.avis),valider:T(r.valider),motif:T(r.motif),catSrc:T(r.categorie),raw:r.raw||{},hist:[],manual:false,validated:false,dup:null,notDup:[],siblings:1};
 c.etype='';c.official=false;c.nameMatch=false;if(c.email)Object.assign(c,classifyEmail(c.email,c.club,c.source,c.nom));
 if(c.fn==='Fonction inconnue'&&c.email&&(c.etype==='fonction'||c.etype==='générique')){const l=strip(c.email.split('@')[0]);for(const [re,fn] of EM_HINT) if(re.test(l)){c.fn=fn;c.fnRule='boîte email « '+c.email.split('@')[0]+' »';break;}}
 let cc=c.catSrc?normCat(c.catSrc,c.fn,c.source,c.nom):null;if(cc&&cc[0]!=='Non déterminé'&&cc[0]!=='Toutes catégories')cc=[cc[0],'Catégorie du fichier : '+c.catSrc];else cc=null;
 if(!cc)cc=normCat(fnRaw+(c.email&&c.etype==='fonction'?' '+c.email.split('@')[0]:''),c.fn,c.source,c.nom);c.cat=cc[0];c.catWhy=cc[1];
 qualify(c);return c;
}
/* Réapplique sur un contact les trouvailles de l'IA déjà enregistrées. */
function applyAi(c,ai){
 if(!ai||!ai.aiDone)return c;
 Object.assign(c,{aiDone:true,aiFn:ai.aiFn||null,aiCat:ai.aiCat||null,aiFootball:ai.aiFootball,aiConfidence:ai.aiConfidence,aiEvidence:ai.aiEvidence||'',aiSource:ai.aiSource||'',aiError:ai.aiError||''});
 if(ai.aiFn){c.fn=ai.aiFn;c.fnRule='IA (page source)';}
 if(ai.aiCat){c.cat=ai.aiCat;c.catWhy='IA (page source)';}
 qualify(c);return c;
}
/* Résultat d'une recherche internet : la fonction et la catégorie ne remplacent que des valeurs inconnues. */
function applySearch(c,r){
 if(!r||!r.srchDone)return c;
 Object.assign(c,{srchDone:true,srchFn:r.srchFn||null,srchCat:r.srchCat||null,srchFootball:r.srchFootball??null,srchConfidence:r.srchConfidence??null,srchEvidence:r.srchEvidence||'',srchSource:r.srchSource||'',srchEmail:r.srchEmail||'',srchError:r.srchError||''});
 if(r.srchFn&&(c.fn==='Fonction inconnue'||c.fn==='Autre fonction')){c.fn=r.srchFn;c.fnRule='recherche internet';}
 if(r.srchCat&&c.cat==='Non déterminé'){c.cat=r.srchCat;c.catWhy='recherche internet';}
 qualify(c);return c;
}
/* Correspondance automatique des colonnes à partir des en-têtes. */
const TARGETS=[['ref','Référence',['reference','ref','id','identifiant']],['club','Club',['club','nom du club','equipe','team']],['pays','Pays',['pays','country','pais','nation']],['fonction','Fonction',['fonction','poste','role','function','cargo','funcao']],['nom','Nom',['nom','name','nom complet','prenom nom','contact name']],['contact','Contact (email et/ou tél.)',['contact','coordonnees','coordonnee']],['email','Email',['email','e-mail','mail','courriel']],['telephone','Téléphone',['telephone','tel','phone','mobile','portable','gsm']],['niveau','Niveau',['niveau','level','division','championnat']],['source','Source',['source','url','lien','origine']],['avis','Avis',['avis','fiabilite','confiance']],['categorie','Catégorie',['categorie','category','categoria','kategorie']],['motif','Motif / remarque',['pourquoi','motif','raison','remarque','commentaire']],['valider','Valider',['valider','valide','validation']]];
function autoMap(h,sample){const H=h.map(strip),used=new Set(),map={};
 for(const [k,,syn] of TARGETS){const i=H.findIndex((x,j)=>!used.has(j)&&syn.includes(x));if(i>=0){map[k]=i;used.add(i);}}
 for(const [k,,syn] of TARGETS){if(map[k]!==undefined)continue;const i=H.findIndex((x,j)=>!used.has(j)&&syn.some(s=>x.includes(s)));if(i>=0){map[k]=i;used.add(i);}}
 /* Une colonne « Contact » qui ne contient ni email ni téléphone est en fait le nom de la personne. */
 if(Array.isArray(sample)&&map.contact!==undefined&&map.nom===undefined){const vals=sample.map(r=>String(r[map.contact]??'').trim()).filter(Boolean);const coord=vals.filter(v=>/@/.test(v)||/\d{6,}/.test(v.replace(/[\s.\-()]/g,''))).length;if(vals.length&&coord/vals.length<0.3){map.nom=map.contact;delete map.contact;}}
 return map;}
function rowObj(headers,map,row){const r={raw:{}};headers.forEach((h,i)=>r.raw[h||('Colonne '+(i+1))]=row[i]??'');for(const [k] of TARGETS) r[k]=map[k]!==undefined?(row[map[k]]??''):'';return r;}

/* Fonction écrite comme NextMoov la reclasse sans perdre la catégorie (règles d'import NextMoov du 2026-12-10). */
const AGE=['U23','U19','U18','U17','U16','U15','U14'];
function nmFn(c){
 const fn=c.fn,cat=c.cat,raw=String(c.fnRaw||'');
 const coachLike=fn==='Entraîneur'||fn==='Responsable de catégorie';
 if(coachLike){
  if(AGE.includes(cat)) return 'Entraîneur '+cat;
  if(cat==='Équipe première / Senior') return 'Entraîneur · Équipe première / Senior';
  if(cat==='Féminines') return 'Entraîneur Seniors féminines';
  if(cat==='École de foot'){const u=strip(raw).match(/\bu ?(6|7|8|9|10|11|12|13)\b/);return u?'Entraîneur U'+u[1]:'Entraîneur · École de foot';}
  if(cat==='Réserve'||cat==='Formation') return 'Entraîneur · '+cat;
  return fn==='Entraîneur'?'Entraîneur':'Responsable de catégorie';
 }
 const M={'Président':'Président','Vice-président':'Vice-président','Directeur sportif':'Directeur sportif','Responsable sportif':'Responsable technique','Responsable technique':'Responsable technique','Responsable de la formation':'Responsable de la formation · Formation',"Responsable de l'école de football":'Responsable école de foot','Responsable jeunes':'Responsable des jeunes','Secrétaire':'Secrétaire','Recruteur':'Recruteur','Responsable administratif':'Responsable administratif'};
 if(M[fn]) return M[fn];
 return raw.split('·')[0].trim();
}
const api={nmFn,applyAi,applySearch,strip,FUNCS,CATS,KEY,BOARD,CLUBWIDE,normFn,normCat,parseContact,classifyEmail,phoneType,qualify,keysOf,buildContact,TARGETS,autoMap,rowObj,EM_HINT};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.NXRules=api;
})(typeof globalThis!=='undefined'?globalThis:this);
