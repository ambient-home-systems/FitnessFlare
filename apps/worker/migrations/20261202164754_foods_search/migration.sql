-- Custom SQL migration file, put your code below! --
-- The food search index (implementation plan §6.3, T1.8): FTS5 over a
-- food's name and brand, with the foods table as its content, kept in step by
-- three triggers. drizzle-kit cannot model a virtual table, so it is written
-- by hand. Text a person types reaches MATCH only through the repository's
-- quoting (data/repos/foods.ts), as a bound parameter.
CREATE VIRTUAL TABLE `foods_fts` USING fts5(name, brand, content='foods', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
--> statement-breakpoint
CREATE TRIGGER `foods_fts_insert` AFTER INSERT ON `foods` BEGIN
  INSERT INTO `foods_fts` (rowid, name, brand) VALUES (new.rowid, new.name, coalesce(new.brand, ''));
END;
--> statement-breakpoint
CREATE TRIGGER `foods_fts_delete` AFTER DELETE ON `foods` BEGIN
  INSERT INTO `foods_fts` (`foods_fts`, rowid, name, brand) VALUES ('delete', old.rowid, old.name, coalesce(old.brand, ''));
END;
--> statement-breakpoint
CREATE TRIGGER `foods_fts_update` AFTER UPDATE OF name, brand ON `foods` BEGIN
  INSERT INTO `foods_fts` (`foods_fts`, rowid, name, brand) VALUES ('delete', old.rowid, old.name, coalesce(old.brand, ''));
  INSERT INTO `foods_fts` (rowid, name, brand) VALUES (new.rowid, new.name, coalesce(new.brand, ''));
END;
