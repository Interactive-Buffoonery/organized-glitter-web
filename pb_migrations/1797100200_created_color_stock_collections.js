/// <reference path="../pb_data/types.d.ts" />
const OWNER = '@request.auth.verified = true && user = @request.auth.id';
const OWNED_PROJECT = `${OWNER} && project.user = @request.auth.id`;
const KEEP_OWNER = '@request.body.user:changed = false';

const idField = collection => ({
  autogeneratePattern: '[a-z0-9]{15}',
  id: `text_${collection}_id`,
  max: 15,
  min: 15,
  name: 'id',
  pattern: '^[a-z0-9]+$',
  primaryKey: true,
  required: true,
  system: true,
  type: 'text',
});
const relation = (collection, name, collectionId) => ({
  id: `relation_${collection}_${name}`,
  name,
  type: 'relation',
  required: true,
  maxSelect: 1,
  cascadeDelete: true,
  collectionId,
});
const text = (collection, name, required, extra = {}) => ({
  id: `text_${collection}_${name}`,
  name,
  type: 'text',
  required,
  max: 200,
  ...extra,
});
const number = (collection, name, extra = {}) => ({
  id: `number_${collection}_${name}`,
  name,
  type: 'number',
  min: 0,
  max: null,
  onlyInt: false,
  ...extra,
});
const autodates = collection => [
  {
    id: `autodate_${collection}_created`,
    name: 'created',
    type: 'autodate',
    onCreate: true,
    onUpdate: false,
  },
  {
    id: `autodate_${collection}_updated`,
    name: 'updated',
    type: 'autodate',
    onCreate: true,
    onUpdate: true,
  },
];
const ownerRules = (rule, updateRule) => ({
  listRule: rule,
  viewRule: rule,
  createRule: rule,
  updateRule,
  deleteRule: rule,
});
const SPARE_SHAPES = [
  'round',
  'square',
  'special',
  'crystal_round',
  'crystal_square',
  'crystal_special',
];
const NAMES = ['kit_colors', 'spare_drills', 'custom_colors'];

migrate(
  app => {
    const users = '_pb_users_auth_';
    app.save(
      new Collection({
        name: 'kit_colors',
        id: 'pbc_1797100201',
        type: 'base',
        fields: [
          idField('kit_colors'),
          relation('kit_colors', 'user', users),
          relation('kit_colors', 'project', 'pbc_484305853'),
          text('kit_colors', 'catalog', true),
          text('kit_colors', 'code', true),
          text('kit_colors', 'name', false),
          text('kit_colors', 'drill_type', false),
          text('kit_colors', 'color_problem', false, { max: 2000 }),
          number('kit_colors', 'bags_required'),
          number('kit_colors', 'bags_short'),
          { id: 'bool_kit_colors_added_to_spares', name: 'added_to_spares', type: 'bool' },
          ...autodates('kit_colors'),
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_kit_colors_project_color ON kit_colors (project, catalog, code, drill_type)',
        ],
        ...ownerRules(
          OWNED_PROJECT,
          `${OWNED_PROJECT} && ${KEEP_OWNER} && @request.body.project:changed = false`
        ),
      })
    );
    app.save(
      new Collection({
        name: 'spare_drills',
        id: 'pbc_1797100202',
        type: 'base',
        fields: [
          idField('spare_drills'),
          relation('spare_drills', 'user', users),
          text('spare_drills', 'catalog', true),
          text('spare_drills', 'code', true),
          text('spare_drills', 'name', false),
          ...SPARE_SHAPES.map(shape => number('spare_drills', shape)),
          ...autodates('spare_drills'),
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_spare_drills_user_color ON spare_drills (user, catalog, code)',
        ],
        ...ownerRules(OWNER, `${OWNER} && ${KEEP_OWNER}`),
      })
    );
    return app.save(
      new Collection({
        name: 'custom_colors',
        id: 'pbc_1797100203',
        type: 'base',
        fields: [
          idField('custom_colors'),
          relation('custom_colors', 'user', users),
          text('custom_colors', 'code', true),
          text('custom_colors', 'name', false),
          text('custom_colors', 'hex', false, { max: 7, pattern: '^#[0-9A-Fa-f]{6}$' }),
          ...autodates('custom_colors'),
        ],
        indexes: ['CREATE UNIQUE INDEX idx_custom_colors_user_code ON custom_colors (user, code)'],
        ...ownerRules(OWNER, `${OWNER} && ${KEEP_OWNER}`),
      })
    );
  },
  app => {
    for (const name of NAMES) {
      if (app.countRecords(app.findCollectionByNameOrId(name)) > 0)
        throw new Error(`Refusing destructive rollback: ${name} contains saved user work.`);
    }
    for (const name of NAMES) app.delete(app.findCollectionByNameOrId(name));
  }
);
