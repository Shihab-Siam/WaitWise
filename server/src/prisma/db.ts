import { sqlPool } from './sql.ts';
import 'temporal-polyfill/full/global'; // must be first
import 'dotenv/config';
import postgres from '@prisma/orm-postgres/runtime';
import type { Contract as GeneratedContract } from './contract.d';
import contractJson from './contract.json' with { type: 'json' };

/**
 * contract.json contains `nullable` on relation metadata, but the generated
 * contract.d.ts currently omits that property. Add it to the TypeScript view
 * only; neither generated artifact nor runtime contract is changed.
 */
type WithRelationNullability<Relations> =
  Relations extends object
    ? {
        [R in keyof Relations]: Relations[R] extends object
          ? Relations[R] & { readonly nullable: boolean }
          : Relations[R];
      }
    : Relations;

type PatchModels<Models> =
  Models extends object
    ? {
        [M in keyof Models]: Models[M] extends {
          readonly relations: infer Relations;
        }
          ? Omit<Models[M], 'relations'> & {
              readonly relations: WithRelationNullability<Relations>;
            }
          : Models[M];
      }
    : Models;

type PatchNamespaces<Namespaces> =
  Namespaces extends object
    ? {
        [N in keyof Namespaces]: Namespaces[N] extends {
          readonly models: infer Models;
        }
          ? Omit<Namespaces[N], 'models'> & {
              readonly models: PatchModels<Models>;
            }
          : Namespaces[N];
      }
    : Namespaces;

type RuntimeContract =
  GeneratedContract extends { readonly domain: infer Domain }
    ? Omit<GeneratedContract, 'domain'> & {
        readonly domain: Domain extends {
          readonly namespaces: infer Namespaces;
        }
          ? Omit<Domain, 'namespaces'> & {
              readonly namespaces: PatchNamespaces<Namespaces>;
            }
          : Domain;
      }
    : GeneratedContract;

export const db = postgres<RuntimeContract>({
  contractJson,
  pg: sqlPool,
});
