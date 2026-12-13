/// <reference path="../pb_data/types.d.ts" />

// ponytail: 0 reads as blank, matching width/height; a free kit reads as no price. Add a
// *_has_value flag like width_has_value if a recorded zero ever needs to differ from blank.
const money = name => ({
  id: `number_project_${name}`,
  name,
  type: 'number',
  min: 0,
  max: null,
  onlyInt: false,
  required: false,
});

const projectFields = [
  money('price'),
  money('shipping_cost'),
  money('tax'),
  money('total_paid'),
  {
    id: 'text_project_currency',
    name: 'currency',
    type: 'text',
    min: 0,
    max: 3,
    pattern: '^[A-Z]{3}$',
    required: false,
  },
  {
    id: 'number_project_rating',
    name: 'rating',
    type: 'number',
    min: 0,
    max: 5,
    onlyInt: true,
    required: false,
  },
  {
    id: 'select_project_outcome',
    name: 'outcome',
    type: 'select',
    maxSelect: 1,
    values: ['kept', 'gifted'],
    required: false,
  },
  {
    id: 'select_project_drill_coverage',
    name: 'drill_coverage',
    type: 'select',
    maxSelect: 1,
    values: ['full', 'partial'],
    required: false,
  },
  {
    id: 'number_project_total_minutes',
    name: 'total_minutes',
    type: 'number',
    min: 0,
    max: null,
    onlyInt: true,
    required: false,
  },
];

migrate(
  app => {
    const projects = app.findCollectionByNameOrId('pbc_484305853');
    for (const field of projectFields) {
      if (!projects.fields.getByName(field.name)) projects.fields.add(new Field(field));
    }
    app.save(projects);

    const users = app.findCollectionByNameOrId('_pb_users_auth_');
    if (!users.fields.getByName('default_currency')) {
      users.fields.add(
        new Field({
          id: 'text_default_currency',
          name: 'default_currency',
          type: 'text',
          min: 0,
          max: 3,
          pattern: '^[A-Z]{3}$',
          required: false,
        })
      );
      app.save(users);
    }
  },
  () => {
    throw new Error(
      'Refusing destructive rollback: removing import fields would lose project costs and ratings.'
    );
  }
);
