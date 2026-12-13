/// <reference path="../pb_data/types.d.ts" />

const projectFields = [
  ...['price', 'shipping_cost', 'tax', 'total_paid'].flatMap(name => [
    {
      id: `number_project_${name}`,
      name,
      type: 'number',
      min: 0,
      max: null,
      onlyInt: false,
      required: false,
    },
    {
      id: `bool_project_${name}_has_value`,
      name: `${name}_has_value`,
      type: 'bool',
      required: false,
    },
  ]),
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
