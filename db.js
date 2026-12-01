// _plane · Firebase data layer
// Firestore only (works on the free Spark plan — Cloud Storage now needs Blaze).
//   planes/{id}  light record: landing spot, heading, small thumbnail  → listed on the map
//   photos/{id}  the full paper texture (JPEG data URL)                → loaded when someone unfolds it
//   users/{uid}  last post time, used by the rules as a 20 s cooldown
const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';

// map grid cells used for "what's near here" queries
export const cell01 = (lat, lng) => `${Math.floor(lat * 10)}_${Math.floor(lng * 10)}`;   // ~0.1° (≈10 km)
export const cell1 = (lat, lng) => `${Math.floor(lat)}_${Math.floor(lng)}`;               // 1°

function cellsIn(b, per) {   // all cells touching the bounds, or null if more than Firestore's 30 'in' values
  const out = [];
  for (let a = Math.floor(b.south * per); a <= Math.floor(b.north * per); a++)
    for (let o = Math.floor(b.west * per); o <= Math.floor(b.east * per); o++) {
      out.push(`${a}_${o}`);
      if (out.length > 30) return null;
    }
  return out;
}

export async function createDB(config) {
  const [{ initializeApp }, { getAuth, signInAnonymously }, fs] = await Promise.all([
    import(SDK + 'firebase-app.js'),
    import(SDK + 'firebase-auth.js'),
    import(SDK + 'firebase-firestore.js'),
  ]);
  const { getFirestore, collection, doc, writeBatch, serverTimestamp, query, where, orderBy, limit, getDocs, getDoc } = fs;
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  let signing = null;
  const signIn = () => (signing ??= signInAnonymously(auth).then(c => c.user.uid).catch(e => { signing = null; throw e; }));

  return {
    uid: () => auth.currentUser?.uid ?? null,

    /** plane: {lat, lng, heading, roll, km, landscape} · thumb/img: JPEG data URLs · returns the new id */
    async save(plane, thumb, img) {
      const uid = await signIn();
      const ref = doc(collection(db, 'planes'));
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), { last: serverTimestamp() });
      batch.set(ref, {
        lat: plane.lat, lng: plane.lng, heading: plane.heading, roll: plane.roll,
        km: plane.km, landscape: !!plane.landscape,
        c01: cell01(plane.lat, plane.lng), c1: cell1(plane.lat, plane.lng),
        thumb, uid, createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'photos', ref.id), { img, uid, createdAt: serverTimestamp() });
      await batch.commit();
      return ref.id;
    },

    /** newest planes inside a lng/lat box {west, south, east, north} */
    async near(bounds, max = 80) {
      let field = 'c01', cells = cellsIn(bounds, 10);
      if (!cells) { field = 'c1'; cells = cellsIn(bounds, 1); }
      if (!cells) return [];
      const snap = await getDocs(query(collection(db, 'planes'), where(field, 'in', cells), orderBy('createdAt', 'desc'), limit(max)));
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    },

    /** full paper texture of one plane (data URL) */
    async photo(id) {
      const s = await getDoc(doc(db, 'photos', id));
      return s.exists() ? s.data().img : null;
    },
  };
}
