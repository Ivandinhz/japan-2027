"""Builds the standalone site (index.html here) from the Claude planner (../index.html).

Run from this folder after changing the planner:  python3 build.py
It swaps Claude's storage for Firebase and adds the trip-password screen.
"""
from pathlib import Path

here = Path(__file__).parent
s = (here.parent / "index.html").read_text()


def swap(old, new):
    global s
    assert s.count(old) == 1, f"Couldn't find exactly one: {old[:60]}"
    s = s.replace(old, new)


# Drop the claude.ai-only search tag.
start = s.index('<meta name="claude:search"')
s = s[:start] + s[s.index(">", start) + 2:]

# Password screen styles.
swap("</style>", """
#gate{position:fixed;inset:0;z-index:50;background:var(--red);color:#fff;display:grid;place-items:center;padding:24px}
#gate form{width:min(380px,100%);display:grid;gap:14px}
#gate h1{font-size:clamp(36px,9vw,50px);white-space:nowrap}
#gate p{margin:0;opacity:.92}
#gate input{min-height:48px;border-radius:12px;border:0;padding:0 14px;color:#15171c;background:#fff}
#gate button{background:#15171c;color:#fff}
#gate .err{min-height:1.4em;font-weight:700}
.foot-tools{display:flex;gap:16px;flex-wrap:wrap;margin-top:10px}
.foot-tools button,.foot-tools label{background:none;border:0;padding:0;min-height:0;color:var(--ai);font-weight:700;text-decoration:underline;cursor:pointer;font-size:14px}
</style>""")

# Password screen, footer tools and the Firebase bridge.
swap("<dialog id=\"dlg\">", """<div id="gate" hidden>
 <form id="gateForm">
  <h1>JAPAN 2027 <span class="flag-jp" role="img" aria-label="Japan flag"></span></h1>
  <p>Enter the trip password to open the planner.</p>
  <input id="gatePw" type="password" autocomplete="current-password" aria-label="Trip password" placeholder="Trip password" required>
  <button>Open planner</button>
  <div class="err" id="gateErr" role="alert"></div>
 </form>
</div>

<dialog id="dlg">""")
swap("""Booking refs stay hidden until you tap Show refs.</div>""",
     """Booking refs stay hidden until you tap Show refs.
  <div class="foot-tools"><button type="button" id="signOut">Sign out on this device</button><label>Restore from backup file<input type="file" id="restore" accept="application/json" hidden></label></div></div>""")
swap("<script>\n{", """<script>window.tripDB=new Promise(r=>window.__tripReady=r);</script>
<script type="module">
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {initializeFirestore,collection,onSnapshot,doc,setDoc,deleteDoc,writeBatch} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {firebaseConfig,TRIP_EMAIL} from './firebase-config.js';
const app=initializeApp(firebaseConfig),auth=getAuth(app),fs=initializeFirestore(app,{ignoreUndefinedProperties:true});
const api={
 collection:c=>({onSnapshot:(cb,err)=>onSnapshot(collection(fs,c),s=>cb({docs:s.docs.map(d=>({id:d.id,data:()=>d.data()}))}),err)}),
 doc:p=>{const[c,id]=p.split('/');const r=doc(fs,c,id);return{set:d=>setDoc(r,d),delete:()=>deleteDoc(r)}}
};
const gate=document.getElementById('gate'),err=document.getElementById('gateErr');
let ready=false;
onAuthStateChanged(auth,u=>{gate.hidden=!!u;if(u&&!ready){ready=true;window.__tripReady(api)}});
document.getElementById('gateForm').onsubmit=async e=>{e.preventDefault();err.textContent='';
 try{await signInWithEmailAndPassword(auth,TRIP_EMAIL,document.getElementById('gatePw').value)}
 catch(x){err.textContent=x.code==='auth/too-many-requests'?'Too many tries. Wait a minute and try again.':'That password didn’t work.'}};
document.getElementById('signOut').onclick=()=>signOut(auth).then(()=>location.reload());
document.getElementById('restore').onchange=async e=>{const f=e.target.files[0];if(!f)return;
 if(!confirm('Copy everything in '+f.name+' into the planner? Items with the same name get replaced.'))return;
 const data=JSON.parse(await f.text());let b=writeBatch(fs),n=0;
 for(const[c,docs]of Object.entries(data))for(const[id,v]of Object.entries(docs)){b.set(doc(fs,c,id),v);if(++n%400===0){await b.commit();b=writeBatch(fs)}}
 await b.commit();alert('Restored '+n+' items.');e.target.value=''};
</script>
<script>
{""")

# Keep flight details out of the public code: tickets fill in from the data after sign-in.
t0 = s.index('<div class="tickets" id="tickets">')
t1 = s.index("   </div>\n  </div>", t0)
s = s[:t0] + '<div class="tickets" id="tickets">\n' + s[t1:]

# Use Firebase instead of Claude's storage.
swap("try{db=await window.claude?.use?.('db')}catch(e){db=null}", "try{db=await window.tripDB}catch(e){db=null}")
swap("status('Still loading… open on claude.ai to see saved plans')", "status('Still loading… check your connection')")
swap("status('Plans load when you open this on claude.ai')", "status('Couldn’t connect to the planner')")
swap("status('Can’t save here — open this page on claude.ai')", "status('Can’t save yet — still connecting')")

(here / "index.html").write_text(s)
print("Built index.html")
