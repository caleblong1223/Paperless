module.exports = {
  presets: [
    [
      '@babel/preset-env',
      {
        targets: { node: 'current' },
        modules: false
      }
    ],
    '@babel/preset-typescript'
  ],
  plugins: [
    '@babel/plugin-syntax-import-meta',
    ['@babel/plugin-transform-modules-commonjs', {
      allowTopLevelThis: true
    }]
  ],
  env: {
    test: {
      presets: [
        [
          '@babel/preset-env',
          {
            targets: { node: 'current' },
            modules: 'commonjs'
          }
        ],
        '@babel/preset-typescript'
      ],
      plugins: [
        '@babel/plugin-syntax-import-meta',
        ['@babel/plugin-transform-modules-commonjs', {
          allowTopLevelThis: true
        }]
      ]
    }
  }
};
