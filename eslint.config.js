import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import importX from 'eslint-plugin-import-x';

const MODULOS = ['inicio', 'vendas', 'receber', 'clientes', 'produtos', 'financeiro', 'relatorios', 'importacao', 'ajuda', 'ajustes', 'acesso', 'diagnostico'];

// 12.5: cada módulo só importa de componentes, dominio, servicos e de si mesmo.
const zonasModulos = MODULOS.map((m) => ({
  target: `./src/modulos/${m}`,
  from: './src/modulos',
  except: [`./${m}`],
  message: 'Um módulo não importa de outro módulo (12.5).',
}));

export default tseslint.config(
  { ignores: ['.size-limit.cjs', 'scripts/**', 'public/sw.js', 'desktop/pagina-local/**', 'dist', 'coverage', 'node_modules', 'desktop/src-tauri/target', 'worker/.wrangler', 'public/sw.js'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { 'react-hooks': reactHooks, 'import-x': importX },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-restricted-syntax': [
        'error',
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'Proibido (13.4).' },
        { selector: 'CatchClause[body.body.length=0]', message: 'Não esconda erro com catch vazio (24.2).' },
      ],
      'no-restricted-imports': [
        'error',
        { paths: [
          { name: '@supabase/supabase-js', message: 'Use auth-js e postgrest-js diretamente (12.3).' },
          { name: 'moment', message: 'Proibido (18.5). Use Intl.' },
          { name: 'lodash', message: 'Proibido (18.5).' },
        ] },
      ],
      'import-x/no-restricted-paths': ['error', {
        zones: [
          ...zonasModulos,
          { target: './src/dominio', from: ['./src/modulos', './src/componentes', './src/servicos', './src/app'], message: 'dominio/ só contém regras puras.' },
          { target: './src/componentes', from: ['./src/modulos', './src/app'], message: 'Componentes não dependem de módulos.' },
        ],
      }],
    },
  },
  {
    // Nos testes, afirmar que a linha existe faz parte da verificação.
    files: ['testes/**/*.ts', '**/*.test.ts', '**/*.test.tsx'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unnecessary-type-parameters': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },
  { files: ['**/*.js', '**/*.cjs'], ...tseslint.configs.disableTypeChecked },
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: { require: 'readonly', module: 'writable' } } },
);
