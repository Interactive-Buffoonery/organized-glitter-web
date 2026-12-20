/// <reference path="../pb_data/types.d.ts" />

const parentName = 'craft_collections';
const parentId = 'pbc_1797400000';
const verified = '@request.auth.id != "" && @request.auth.verified = true';
const owner = `${verified} && user = @request.auth.id`;

const idField = {
  autogeneratePattern: '[a-z0-9]{15}',
  id: 'text3208210256',
  max: 15,
  min: 15,
  name: 'id',
  pattern: '^[a-z0-9]+$',
  primaryKey: true,
  required: true,
  system: true,
  type: 'text',
};
const relation = (name, collectionId) => ({
  id: `relation_${name}`,
  name,
  type: 'relation',
  required: true,
  maxSelect: 1,
  cascadeDelete: true,
  collectionId,
});
const text = (name, max, options = {}) => ({
  id: `text_${name}`,
  name,
  type: 'text',
  max,
  ...options,
});
const autodates = ['created', 'updated'].map(name => ({
  id: `autodate_${name}`,
  name,
  type: 'autodate',
  onCreate: true,
  onUpdate: name === 'updated',
}));
const rules = (rule, updateRule = null) => ({
  listRule: rule,
  viewRule: rule,
  createRule: rule,
  updateRule,
  deleteRule: rule,
});

migrate(
  app => {
    app.save(
      new Collection({
        name: parentName,
        id: parentId,
        type: 'base',
        fields: [
          idField,
          relation('user', '_pb_users_auth_'),
          text('name', 80, { required: true }),
          text('description', 2000),
          text('start_day', 10),
          text('end_day', 10),
          text('restore_key', 36, {
            required: true,
            pattern: '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$',
          }),
          ...autodates,
        ],
        indexes: [
          'CREATE INDEX idx_craft_collections_owner_name ON craft_collections (user, name COLLATE NOCASE, id)',
          'CREATE UNIQUE INDEX idx_craft_collections_restore ON craft_collections (user, restore_key)',
        ],
        ...rules(owner, owner),
      })
    );

    const joins = [
      ['pbc_1797400001', 'project', 'projects', 'project.user'],
      ['pbc_1797400002', 'page', 'coloring_pages', 'page.book.user'],
    ];
    for (const [id, target, targetCollection, targetOwner] of joins) {
      const name = `craft_collection_${target}s`;
      app.save(
        new Collection({
          name,
          id,
          type: 'base',
          fields: [
            idField,
            relation('parent', parentId),
            relation(target, app.findCollectionByNameOrId(targetCollection).id),
            ...autodates,
          ],
          indexes: [
            `CREATE UNIQUE INDEX idx_${name}_pair ON ${name} (parent, ${target})`,
            `CREATE INDEX idx_${name}_target ON ${name} (${target}, parent)`,
          ],
          ...rules(
            `${verified} && parent.user = @request.auth.id && ${targetOwner} = @request.auth.id`
          ),
        })
      );
    }
  },
  () => {
    throw new Error('Removing craft collections would discard saved user work.');
  }
);
