/* Local SQLite library and medias. backup 1 archives. */
(function (global) {
  "use strict";
  const fields = ["title","kind","rating","year","synopsis","extra","source","source_id",
    "original_url","cover_url","original_image","custom_image","hide_image","watch_state","expected_rating"];
  const schema = `
    CREATE TABLE IF NOT EXISTS folders(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE COLLATE NOCASE,icon TEXT NOT NULL DEFAULT 'folder',position INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY,title TEXT NOT NULL,kind TEXT NOT NULL,rating REAL NOT NULL DEFAULT 0 CHECK(rating BETWEEN 0 AND 10),year TEXT NOT NULL DEFAULT '',synopsis TEXT NOT NULL DEFAULT '',extra TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',source_id TEXT NOT NULL DEFAULT '',original_url TEXT NOT NULL DEFAULT '',cover_url TEXT NOT NULL DEFAULT '',original_image TEXT NOT NULL DEFAULT '',custom_image TEXT NOT NULL DEFAULT '',hide_image INTEGER NOT NULL DEFAULT 0,watch_state TEXT NOT NULL DEFAULT 'watched' CHECK(watch_state IN ('planned','watched')),expected_rating REAL CHECK(expected_rating BETWEEN 0 AND 10),created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f','now')));
    CREATE TABLE IF NOT EXISTS membership(folder_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,item_id INTEGER REFERENCES items(id) ON DELETE CASCADE,PRIMARY KEY(folder_id,item_id));
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
  `;
  const imageName = n => /^[0-9a-f]{32}\.png$/.test(n || "");
  function rows(db, sql, params = []) {
    const s = db.prepare(sql);
    try {
      s.bind(params);
      const result = [];
      while (s.step()) result.push(s.getAsObject());
      return result;
    } finally { s.free(); }
  }
  function migrate(db) {
    db.run("PRAGMA foreign_keys=ON");
    db.run(schema);
    const cols = new Set(rows(db,"PRAGMA table_info(items)").map(x => x.name));
    for (const [name, definition] of [
      ["cover_url","TEXT NOT NULL DEFAULT ''"],["watch_state","TEXT NOT NULL DEFAULT 'watched'"],["expected_rating","REAL"]
    ]) if (!cols.has(name)) db.run("ALTER TABLE items ADD COLUMN " + name + " " + definition);
    db.run("CREATE UNIQUE INDEX IF NOT EXISTS source_identity ON items(source,source_id) WHERE source<>'' AND source_id<>''");
  }
  function openIDB() {
    return new Promise((resolve,reject) => {
      const req = indexedDB.open("medias-web",1);
      req.onupgradeneeded = () => req.result.createObjectStore("data");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function readIDB(db,key) {
    return new Promise((resolve,reject) => {
      const tx = db.transaction("data","readonly"), req = tx.objectStore("data").get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function writeIDB(db,values) {
    return new Promise((resolve,reject) => {
      const tx = db.transaction("data","readwrite");
      for (const [key,value] of Object.entries(values)) tx.objectStore("data").put(value,key);
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error || Error("Falha ao salvar."));
    });
  }
  class Store {
    constructor(SQL,db,images,idb) { this.SQL=SQL; this.db=db; this.images=images || {}; this.idb=idb; this.queue=Promise.resolve(); }
    static async open(SQL) {
      const idb = await openIDB(), saved = await readIDB(idb,"library");
      const db = saved && saved.db ? new SQL.Database(saved.db) : new SQL.Database();
      migrate(db);
      return new Store(SQL,db,saved && saved.images,idb);
    }
    persist(recovery) {
      const snapshot = {db:this.db.export(),images:{...this.images}};
      // sql.js export reopens the connection and resets connection-local pragmas.
      this.db.run("PRAGMA foreign_keys=ON");
      const values = recovery ? {library:snapshot,recovery} : {library:snapshot};
      this.queue = this.queue.catch(() => {}).then(() => writeIDB(this.idb,values));
      return this.queue;
    }
    list() {
      const membership = {};
      for (const r of rows(this.db,"SELECT * FROM membership")) (membership[r.item_id] ||= []).push(r.folder_id);
      return rows(this.db,"SELECT * FROM items").map(w => ({...w,folders:membership[w.id] || []}));
    }
    folders() { return rows(this.db,"SELECT * FROM folders ORDER BY position,id"); }
    save(w) {
      const title = String(w.title || "").trim(), rating = Number(w.rating || 0);
      const expected = w.expected_rating == null || w.expected_rating === "" ? null : Number(w.expected_rating);
      if (!title || !Number.isFinite(rating) || rating<0 || rating>10 ||
          (expected !== null && (!Number.isFinite(expected) || expected<0 || expected>10))) throw Error("Confira o título e as notas.");
      const data = fields.map(k => k==="title" ? title : k==="rating" ? rating : k==="expected_rating" ? expected :
        k==="hide_image" ? Number(!!w[k]) : k==="watch_state" ? (w[k]==="planned"?"planned":"watched") : String(w[k] || ""));
      let id = Number(w.id || 0);
      this.db.run("BEGIN");
      try {
        if (id) {
          this.db.run("UPDATE items SET "+fields.map(k=>k+"=?").join(",")+" WHERE id=?", [...data,id]);
          this.db.run("DELETE FROM membership WHERE item_id=?", [id]);
        } else {
          this.db.run("INSERT INTO items("+fields.join(",")+") VALUES("+fields.map(()=>"?").join(",")+")",data);
          id=rows(this.db,"SELECT last_insert_rowid() AS id")[0].id;
        }
        for (const f of new Set(w.folders || [])) this.db.run("INSERT OR IGNORE INTO membership(folder_id,item_id) VALUES(?,?)",[Number(f),id]);
        this.db.run("COMMIT");
      } catch (e) { this.db.run("ROLLBACK"); throw e; }
      return id;
    }
    folder(name,id=0) {
      name=String(name).trim(); if (!name) throw Error("Informe o nome da pasta.");
      if (id) this.db.run("UPDATE folders SET name=? WHERE id=?",[name,id]);
      else this.db.run("INSERT INTO folders(name,position) VALUES(?,(SELECT coalesce(max(position),-1)+1 FROM folders))",[name]);
    }
    remove(id) { this.db.run("DELETE FROM items WHERE id=?",[id]); }
    removeFolder(id) { this.db.run("DELETE FROM folders WHERE id=?",[id]); }
    move(ids,to,from) {
      this.db.run("BEGIN");
      try {
        for (const id of ids) {
          this.db.run("INSERT OR IGNORE INTO membership(folder_id,item_id) VALUES(?,?)",[to,id]);
          if (from && from!==to) this.db.run("DELETE FROM membership WHERE folder_id=? AND item_id=?",[from,id]);
        }
        this.db.run("COMMIT");
      } catch(e) { this.db.run("ROLLBACK"); throw e; }
    }
    image(bytes) {
      const name = crypto.randomUUID().replaceAll("-","").toLowerCase()+".png";
      this.images[name]=bytes; return name;
    }
    backup(zip) {
      const files = {"format.txt":new TextEncoder().encode("medias. backup 1"),"library.sqlite3":this.db.export()};
      this.db.run("PRAGMA foreign_keys=ON");
      for (const [name,bytes] of Object.entries(this.images)) if(imageName(name)) files["images/"+name]=bytes;
      return zip.zipSync(files,{level:6});
    }
    async restore(bytes,zip) {
      let total=0;
      const files=zip.unzipSync(bytes,{filter:f=>{
        total+=f.originalSize;
        if(total>2000000000) throw Error("Backup muito grande.");
        if(f.name==="images/") return false;
        if(f.name!=="format.txt" && f.name!=="library.sqlite3" && !(f.name.startsWith("images/") && imageName(f.name.slice(7))))
          throw Error("Arquivo de backup desconhecido.");
        return true;
      }});
      if(!files["format.txt"] || new TextDecoder().decode(files["format.txt"])!=="medias. backup 1" || !files["library.sqlite3"])
        throw Error("Backup incompleto.");
      const next=new this.SQL.Database(files["library.sqlite3"]);
      try {
        if(rows(next,"PRAGMA integrity_check")[0].integrity_check!=="ok") throw Error("Banco inválido.");
        for(const table of ["items","folders","membership","settings"]) rows(next,"SELECT * FROM "+table+" LIMIT 1");
        if(rows(next,"PRAGMA foreign_key_check").length) throw Error("Relações inválidas no backup.");
        migrate(next);
      } catch(e) { next.close(); throw e; }
      const images={};
      for(const [name,data] of Object.entries(files)) if(name.startsWith("images/") && imageName(name.slice(7))) images[name.slice(7)]=data;
      const old={db:this.db.export(),images:{...this.images}};
      this.db.run("PRAGMA foreign_keys=ON");
      // Persist the replacement and a recovery copy together.
      const snapshot={db:next.export(),images};
      await this.queue.catch(()=>{});
      try { await writeIDB(this.idb,{library:snapshot,recovery:old}); }
      catch(e) { next.close(); throw e; }
      this.db.close(); this.db=next; this.db.run("PRAGMA foreign_keys=ON"); this.images=images;
    }
  }
  const api={Store,rows,imageName};
  global.MediaStore=api;
  if(typeof module!=="undefined" && module.exports) module.exports=api;
})(globalThis);
