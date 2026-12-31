import {sqliteTable,text,integer} from "drizzle-orm/sqlite-core";
export const notebooks=sqliteTable("notebooks",{
  owner:text().primaryKey(),
  revision:integer().notNull(),
  content:text().notNull()
})
