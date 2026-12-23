CREATE TABLE IF NOT EXISTS masters (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('company','market','supplier','category')),
 name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
 UNIQUE(kind,name COLLATE NOCASE)
);
CREATE TABLE IF NOT EXISTS rules (
 id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, actor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fx (
 id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, actor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS batches (
 id TEXT PRIMARY KEY, company TEXT NOT NULL, market TEXT NOT NULL, supplier TEXT NOT NULL, month TEXT NOT NULL,
 reference TEXT NOT NULL, currency TEXT NOT NULL, source_currency TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'Draft', data TEXT NOT NULL CHECK(json_valid(data)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, actor TEXT NOT NULL, event TEXT NOT NULL DEFAULT 'Created',
 UNIQUE(company,market,supplier,reference COLLATE NOCASE)
);
CREATE TABLE IF NOT EXISTS documents (
 id TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES batches(id), sha TEXT NOT NULL,
 name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, role TEXT NOT NULL,
 obj_key TEXT NOT NULL UNIQUE, actor TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(batch_id,sha)
);
CREATE TABLE IF NOT EXISTS audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL DEFAULT ''
);
CREATE TRIGGER IF NOT EXISTS batch_insert AFTER INSERT ON batches BEGIN
 INSERT INTO audit(actor,action,target,detail) VALUES(NEW.actor,'Created batch',NEW.id,NEW.reference);
END;
CREATE TRIGGER IF NOT EXISTS batch_update AFTER UPDATE ON batches BEGIN
 INSERT INTO audit(actor,action,target,detail) VALUES(NEW.actor,NEW.event,NEW.id,'Revision '||NEW.revision||' · '||NEW.status);
END;
CREATE TRIGGER IF NOT EXISTS rule_insert AFTER INSERT ON rules BEGIN
 INSERT INTO audit(actor,action,target,detail) VALUES(NEW.actor,'Added rule version',NEW.id,NEW.data);
END;
CREATE TRIGGER IF NOT EXISTS fx_insert AFTER INSERT ON fx BEGIN
 INSERT INTO audit(actor,action,target,detail) VALUES(NEW.actor,'Added FX version',NEW.id,NEW.data);
END;
CREATE TRIGGER IF NOT EXISTS doc_insert AFTER INSERT ON documents BEGIN
 INSERT INTO audit(actor,action,target,detail) VALUES(NEW.actor,'Uploaded document',NEW.batch_id,NEW.name);
END;
CREATE TABLE IF NOT EXISTS batch_revisions (
 batch_id TEXT NOT NULL REFERENCES batches(id), revision INTEGER NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
 actor TEXT NOT NULL, event TEXT NOT NULL, ts TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(batch_id,revision)
);
CREATE TRIGGER IF NOT EXISTS revision_insert AFTER INSERT ON batches BEGIN
 INSERT INTO batch_revisions(batch_id,revision,status,data,actor,event) VALUES(NEW.id,NEW.revision,NEW.status,NEW.data,NEW.actor,NEW.event);
END;
CREATE TRIGGER IF NOT EXISTS revision_update AFTER UPDATE ON batches BEGIN
 INSERT INTO batch_revisions(batch_id,revision,status,data,actor,event) VALUES(NEW.id,NEW.revision,NEW.status,NEW.data,NEW.actor,NEW.event);
END;
