import {sqliteTable,text,integer,index,primaryKey} from 'drizzle-orm/sqlite-core'
export const people=sqliteTable('people',{
 id:integer().primaryKey({autoIncrement:true}),account:text().notNull().unique(),
 name:text().notNull(),photo:text().notNull(),seen:integer().notNull()
})
export const messages=sqliteTable('messages',{
 id:integer().primaryKey({autoIncrement:true}),
 sender:integer().notNull().references(()=>people.id),
 recipient:integer().notNull().references(()=>people.id),
 body:text().notNull(),sent:integer().notNull(),opened:integer()
},t=>[index('dialog').on(t.sender,t.recipient,t.id),index('incoming').on(t.recipient,t.opened)])
export const collection=sqliteTable('collection',{
 account:text().notNull(),track:text().notNull(),info:text().notNull(),added:integer().notNull()
},t=>[primaryKey({columns:[t.account,t.track]})])
