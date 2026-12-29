import { z } from 'zod';

import { REQUEST_LIMITS } from './requestSchemas.js';

// Listing query: `filter`, `sort` and `pagination`, decoded from the query
// string into the `QueryOptions` the use cases take. Every field declares its
// operators; anything else is an unknown field (the validation step makes the
// schema strict). Values are typed by the field, never guessed from the text.

export const LIST_LIMITS = {
  defaultPage: 1,
  defaultPageSize: 25,
  maxPageSize: 100
} as const;

const USE_IN = "Use 'in' to match any of several values";
const USE_HAS_ANY = "Use 'hasAny' to match any of several values";
const ONE_OPERATOR = 'Use one operator per field';
const DAY_RANGE = "Use 'gte', 'lte' or both";
const DAY_RANGE_ORDER = 'The first day must not be after the last';

/** Decodes one query-string entry into a typed value. */
type ItemSchema<T> = z.ZodType<T, string>;

/** One query-string value decoded by an item schema. */
type StringItem<T> = z.ZodPipe<z.ZodString, ItemSchema<T>>;

type Operator<S extends z.ZodType> = z.ZodExactOptional<S>;

type Hint = Operator<z.ZodNever>;

/** The schema `z.object` builds for `Shape`. */
type ObjectSchema<Shape extends z.core.$ZodLooseShape> = ReturnType<
  typeof z.object<Shape>
>;

type OperatorField<Shape extends z.core.$ZodLooseShape> = z.ZodExactOptional<
  z.ZodObject<Shape>
>;

const trimmed = <T>(item: z.ZodType<T, string>): StringItem<T> =>
  z.string().trim().pipe(item);

/** Trimmed text, `1..200` characters. */
export const textItem = z.string().trim().min(1).max(REQUEST_LIMITS.shortText);

export const uuidItem = trimmed(z.uuid());

export const enumItem = <const T extends readonly [string, ...string[]]>(
  values: T
): StringItem<T[number]> => trimmed(z.enum(values));

/** A finite decimal number: digits with an optional sign and fraction. */
export const decimalItem = trimmed(
  z
    .string()
    .regex(/^-?\d+(\.\d+)?$/, { message: 'Expected a decimal number' })
    .transform(Number)
    .pipe(z.number())
);

/** A month: a whole number from 1 to 12. */
export const monthItem = trimmed(
  z
    .string()
    .regex(/^([1-9]|1[0-2])$/, {
      message: 'Expected a whole number from 1 to 12'
    })
    .transform(Number)
);

export const dayItem = trimmed(z.iso.date());

/** A boolean: exactly `true` or `false`. */
export const booleanItem = trimmed(
  z.enum(['true', 'false']).transform((value) => value === 'true')
);

// Single-value operators take one string; a repeated key (array) or a nested
// object (`eq[$ne]=x`) is a type error. A comma in `eq`/`has` hints at the
// list operator of the field.
const single = <T>(item: ItemSchema<T>): StringItem<T> => z.string().pipe(item);

const singleWithoutComma = <T>(
  item: ItemSchema<T>,
  hint: string
): StringItem<T> =>
  z
    .string()
    .refine((value) => !value.includes(','), { message: hint })
    .pipe(item);

// A comma-separated string or a repeated key, as trimmed non-blank entries.
export const listEntries = z
  .union([z.string(), z.array(z.string())])
  .transform((value) =>
    [value]
      .flat()
      .flatMap((entry) => entry.split(','))
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0)
  );

type ListOf<T> = z.ZodPipe<typeof listEntries, z.ZodArray<ItemSchema<T>>>;

/** `eq` and `in` on a scalar, which answers list operators with a hint. */
type ScalarField<T> = OperatorField<{
  has: Hint;
  hasAny: Hint;
  eq: Operator<StringItem<T>>;
  in: Operator<ListOf<T>>;
}>;

type EqualityField<T> = OperatorField<{ eq: Operator<StringItem<T>> }>;

// List operators take a comma-separated string or a repeated key. Entries are
// trimmed and blanks dropped; an invalid entry is reported at its index.
const list = <T>(
  item: ItemSchema<T>,
  maxItems: number = REQUEST_LIMITS.listItems
): ListOf<T> => listEntries.pipe(z.array(item).min(1).max(maxItems));

// An operator of the wrong kind for the field: always rejected with a hint.
const hint = (message: string): Hint =>
  z.never({ error: message }).exactOptional();

// Exactly one operator (OpenAPI `minProperties`/`maxProperties: 1`). Skipped
// when the operators already failed, so an unknown operator reports only itself.
const oneOperator = <T extends z.ZodObject>(
  operators: T
): z.ZodExactOptional<T> =>
  operators
    .refine((value) => Object.keys(value).length === 1, {
      message: ONE_OPERATOR,
      when: (payload) => payload.issues.length === 0
    })
    .exactOptional();

// Scalar fields (text, identifier, enumerated) answer list operators with the
// `in` hint.
const scalarHints = {
  has: hint(USE_IN),
  hasAny: hint(USE_IN)
};

/** Text: `eq`, `in`, `contains`, `startsWith`, `endsWith`. */
export const textField = (): OperatorField<{
  has: Hint;
  hasAny: Hint;
  eq: Operator<StringItem<string>>;
  in: Operator<ListOf<string>>;
  contains: Operator<StringItem<string>>;
  startsWith: Operator<StringItem<string>>;
  endsWith: Operator<StringItem<string>>;
}> =>
  oneOperator(
    z.object({
      eq: singleWithoutComma(textItem, USE_IN).exactOptional(),
      in: list(textItem).exactOptional(),
      contains: single(textItem).exactOptional(),
      startsWith: single(textItem).exactOptional(),
      endsWith: single(textItem).exactOptional(),
      ...scalarHints
    })
  );

type IdentifierFieldOptions = { readonly maxItems?: number };

/** Identifier (UUID): `eq`, `in`. */
export const identifierField = ({
  maxItems = REQUEST_LIMITS.listItems
}: IdentifierFieldOptions = {}): ScalarField<string> =>
  oneOperator(
    z.object({
      eq: singleWithoutComma(uuidItem, USE_IN).exactOptional(),
      in: list(uuidItem, maxItems).exactOptional(),
      ...scalarHints
    })
  );

/** Exactly one identifier (UUID): `eq` only. */
export const singleIdentifierField = (): EqualityField<string> =>
  oneOperator(
    z.object({
      eq: single(uuidItem).exactOptional()
    })
  );

/** An exact scalar of `item`: `eq`, `in`. */
export const exactField = <T>(item: ItemSchema<T>): ScalarField<T> =>
  oneOperator(
    z.object({
      eq: singleWithoutComma(item, USE_IN).exactOptional(),
      in: list(item).exactOptional(),
      ...scalarHints
    })
  );

/** One of the declared values: `eq`, `in`. */
export const enumField = <const T extends readonly [string, ...string[]]>(
  values: T
): ScalarField<T[number]> =>
  oneOperator(
    z.object({
      eq: singleWithoutComma(enumItem(values), USE_IN).exactOptional(),
      in: list(enumItem(values)).exactOptional(),
      ...scalarHints
    })
  );

/** A list of `item`: `has` (one value is in the list), `hasAny`. */
export const listField = <T>(
  item: ItemSchema<T>
): OperatorField<{
  has: Operator<StringItem<T>>;
  hasAny: Operator<ListOf<T>>;
  in: Hint;
}> =>
  oneOperator(
    z.object({
      has: singleWithoutComma(item, USE_HAS_ANY).exactOptional(),
      hasAny: list(item).exactOptional(),
      in: hint(USE_HAS_ANY)
    })
  );

/** A numeric range matched against one value: `eq`. */
export const rangeField = (): EqualityField<number> =>
  oneOperator(
    z.object({
      eq: single(decimalItem).exactOptional()
    })
  );

/** A boolean flag: `eq` only; a plant without the flag never matches. */
export const booleanField = (): EqualityField<boolean> =>
  oneOperator(
    z.object({
      eq: single(booleanItem).exactOptional()
    })
  );

export const dayRangeField = (): OperatorField<{
  gte: Operator<StringItem<string>>;
  lte: Operator<StringItem<string>>;
}> =>
  z
    .object({
      gte: single(dayItem).exactOptional(),
      lte: single(dayItem).exactOptional()
    })
    .refine((value) => Object.keys(value).length > 0, {
      message: DAY_RANGE,
      when: (payload) => payload.issues.length === 0
    })
    .refine(
      ({ gte, lte }) => gte === undefined || lte === undefined || gte <= lte,
      {
        message: DAY_RANGE_ORDER,
        when: (payload) => payload.issues.length === 0
      }
    )
    .exactOptional();

const sortDirectionSchema = z.enum(['asc', 'desc']);

const pageNumber = z
  .string()
  .regex(/^[1-9]\d*$/, { message: 'Expected a whole number greater than 0' })
  .transform(Number);

const limitSchema = (maxPageSize: number) =>
  pageNumber
    .pipe(z.int().max(maxPageSize))
    .default(LIST_LIMITS.defaultPageSize);

// Both values are always present in the output, so every listing pages.
const paginationSchema = (maxPageSize: number) =>
  z
    .object({
      page: pageNumber.pipe(z.int()).default(LIST_LIMITS.defaultPage),
      limit: limitSchema(maxPageSize)
    })
    .prefault({});

type PagePagination = ReturnType<typeof paginationSchema>;

type CursorPagination<C extends z.ZodType> = z.ZodPrefault<
  z.ZodObject<{
    limit: ReturnType<typeof limitSchema>;
    cursor: z.ZodExactOptional<C>;
  }>
>;

/**
 * Pagination by cursor, for a listing whose order the client cannot page by
 * number: `cursor` decodes the `nextCursor` of a previous page.
 */
export const cursorPaginationSchema = <C extends z.ZodType>(
  cursor: C
): CursorPagination<C> =>
  z
    .object({
      limit: limitSchema(LIST_LIMITS.maxPageSize),
      cursor: cursor.exactOptional()
    })
    .prefault({});

type Names = readonly [string, ...string[]];

type Selection<T extends Names> = z.ZodPipe<
  z.ZodPipe<typeof listEntries, z.ZodArray<z.ZodString>>,
  z.ZodTransform<readonly T[number][], string[]>
>;

type FieldNames<T extends Names> = readonly Exclude<T[number], 'id'>[];

type FieldSelection<T extends Names> = z.ZodPipe<
  Selection<T>,
  z.ZodTransform<FieldNames<T>, readonly T[number][]>
>;

type Fieldset<Type extends string, T extends Names> = z.ZodObject<
  Record<Type, FieldSelection<T>>
>;

type FieldsetSchema<Type extends string, T extends Names> = z.ZodPipe<
  Fieldset<Type, T>,
  z.ZodTransform<FieldNames<T>, z.output<Fieldset<Type, T>>>
>;

// A selection of declared names (fields, relations): same list syntax as the
// list operators. Names are case-sensitive and checked as a whole list, so the
// issue is reported at the parameter; the output holds each name once, in
// declared order, whatever the request order or repetition.
const selection = <const T extends Names>(names: T): Selection<T> => {
  const known = new Set<string>(names);

  return listEntries
    .pipe(z.array(z.string()).min(1).max(REQUEST_LIMITS.listItems))
    .refine((entries) => entries.every((entry) => known.has(entry)), {
      message: `Expected a comma-separated list of: ${names.join(', ')}`
    })
    .transform((entries): readonly T[number][] => {
      const selected = new Set(entries);

      return names.filter((name) => selected.has(name));
    });
};

/**
 * JSON:API sparse fieldset of the route's own resource type:
 * `fields[<type>]=a,b` → `['a', 'b']`. `id` is accepted and dropped (it is
 * always sent), so `fields[<type>]=id` gives `[]`. Any other type is an
 * unknown field once the schema is made strict.
 */
export const fieldsetSchema = <
  const Type extends string,
  const T extends Names
>(
  type: Type,
  names: T
): FieldsetSchema<Type, T> => {
  type Fields = FieldNames<T>;

  const fields = selection(names).transform((selected): Fields =>
    selected.filter((name): name is Exclude<T[number], 'id'> => name !== 'id')
  );

  return z
    .object({ [type]: fields } as Record<Type, typeof fields>)
    .transform((fieldset): Fields => (fieldset as Record<Type, Fields>)[type]);
};

/** JSON:API include: `include=a,b` → the declared relations named. */
export const includeSchema = <const T extends Names>(
  relations: T
): Selection<T> => selection(relations);

type SelectionCapabilities<F extends z.ZodType, I extends z.ZodType> = {
  fields?: F;
  include?: I;
};

type NoKeys = Record<never, never>;

type SelectionShape<F extends z.ZodType, I extends z.ZodType> = ([F] extends [
  never
]
  ? NoKeys
  : { fields: z.ZodExactOptional<F> }) &
  ([I] extends [never] ? NoKeys : { include: z.ZodExactOptional<I> });

// Only the declared parameters become keys: an undeclared `fields` or
// `include` stays an unknown field.
const selectionShape = <F extends z.ZodType, I extends z.ZodType>({
  fields,
  include
}: SelectionCapabilities<F, I>): SelectionShape<F, I> =>
  ({
    ...(fields && { fields: fields.exactOptional() }),
    ...(include && { include: include.exactOptional() })
  }) as SelectionShape<F, I>;

/**
 * `query` schema of a single read: only the declared `fields` / `include`.
 */
export const readQuerySchema = <
  F extends z.ZodType = never,
  I extends z.ZodType = never
>(
  capabilities: SelectionCapabilities<F, I>
): ObjectSchema<SelectionShape<F, I>> => z.object(selectionShape(capabilities));

type FilterShape = Record<string, z.ZodType>;

type ListQueryShape<
  F extends FilterShape,
  K extends readonly string[],
  FS extends z.ZodType,
  IS extends z.ZodType,
  P extends z.ZodType
> = {
  filter: z.ZodExactOptional<ObjectSchema<F>>;
  sort: z.ZodExactOptional<
    z.ZodRecord<
      z.ZodEnum<z.core.util.ToEnum<K[number]>> & z.core.$partial,
      typeof sortDirectionSchema
    >
  >;
  pagination: P;
} & SelectionShape<FS, IS>;

type ListQueryOutput<
  F extends FilterShape,
  K extends readonly string[],
  FS extends z.ZodType,
  IS extends z.ZodType,
  P extends z.ZodType
> = z.output<ObjectSchema<ListQueryShape<F, K, FS, IS, P>>>;

type ListQuerySchema<
  F extends FilterShape,
  K extends readonly string[],
  FS extends z.ZodType,
  IS extends z.ZodType,
  P extends z.ZodType
> = z.ZodPipe<
  ObjectSchema<ListQueryShape<F, K, FS, IS, P>>,
  z.ZodTransform<
    Awaited<ListQueryOutput<F, K, FS, IS, P>>,
    ListQueryOutput<F, K, FS, IS, P>
  >
>;

// `sort` with no key sorts nothing: it is left out of the output.
const withoutEmptySort = <Q>(query: Q): Q => {
  const { sort, ...rest } = query as { sort?: object };

  return sort === undefined || Object.keys(sort).length > 0
    ? query
    : (rest as Q);
};

type ListQueryCapabilities<
  F extends FilterShape,
  K extends readonly string[],
  FS extends z.ZodType,
  IS extends z.ZodType,
  P extends z.ZodType
> = SelectionCapabilities<FS, IS> & {
  filter: F;
  sortableKeys: K;
  maxPageSize?: number;
  /** Replaces the pagination by page number. */
  pagination?: P;
};

/**
 * Builds the `query` schema of a listing from the resource's filter fields
 * (built with the field helpers above), its sortable keys and, when declared,
 * its `fields` / `include` parameters. Without sortable keys, any key in `sort`
 * is refused. The output is
 * `{ filter?, sort?, pagination, fields?, include? }`; an empty `sort` is left
 * out.
 */
export const listQuerySchema = <
  F extends FilterShape,
  const K extends readonly string[],
  FS extends z.ZodType = never,
  IS extends z.ZodType = never,
  P extends z.ZodType = PagePagination
>({
  filter,
  sortableKeys,
  maxPageSize = LIST_LIMITS.maxPageSize,
  pagination,
  ...capabilities
}: ListQueryCapabilities<F, K, FS, IS, P>): ListQuerySchema<F, K, FS, IS, P> =>
  z
    .object({
      filter: z.object(filter).exactOptional(),
      sort: z
        .partialRecord(z.enum(sortableKeys), sortDirectionSchema)
        .exactOptional(),
      // `P` is the default exactly when no pagination is given.
      pagination: (pagination ?? paginationSchema(maxPageSize)) as P,
      ...selectionShape(capabilities)
    })
    .transform(withoutEmptySort);
