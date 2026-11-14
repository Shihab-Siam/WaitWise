import { graphqlHTTP } from "express-graphql";
import { buildSchema } from "graphql";
import { db } from "../prisma/db.ts";

const schema = buildSchema(`
  type Clinic {
    id: Int
    name: String
    address: String
    area: String
  }
  type Query {
    clinics: [Clinic]
    clinic(id: Int!): Clinic
  }
`);

const root = {
  clinics: async () => {
    const all = await db.orm.public.Clinic.all();
    return all.map(c => ({ id: c.id, name: c.name, address: c.address, area: c.area }));
  },
  clinic: async ({ id }: { id: number }) => {
    const c = await db.orm.public.Clinic.where({ id }).first();
    return c ? { id: c.id, name: c.name, address: c.address, area: c.area } : null;
  }
};

export const graphqlMiddleware = graphqlHTTP({
  schema: schema,
  rootValue: root,
  graphiql: true, // This enables a browser UI for testing!
});
