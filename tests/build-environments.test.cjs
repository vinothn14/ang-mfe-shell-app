const assert = require('node:assert/strict');
const test = require('node:test');
const { projects } = require('../angular.json');
const { scripts } = require('../package.json');

const shell = projects.shell.architect;
const remote = projects['remote-notes'].architect;

for (const [mode, host] of Object.entries({
  development: 'vinothn14.vercel.app',
  vercel: 'vinothn14.vercel.app',
  production: 'vinothn14.netlify.app',
})) {
  test(`shell selects the ${mode} telemetry endpoint through Native Federation`, () => {
    assert.equal(shell.build.configurations[mode].target, `shell:esbuild:${mode}`);
    const source = 'projects/shell/src/environments/environment.ts';
    const config = shell.esbuild.configurations[mode];
    const replacement = config.fileReplacements?.find((file) => file.replace === source);
    const { environment } = require('../' + (replacement?.with ?? source));
    assert.equal(environment.production, mode !== 'development');
    assert.equal(environment.telemetryApiUrl, `https://${host}/api/telemetry`);
  });

  test(`remote uses the ${mode} Notes configuration without telemetry`, () => {
    const target = mode === 'vercel' ? 'production' : mode;
    assert.equal(remote.build.configurations[mode].target, `remote-notes:esbuild:${target}`);
    const source = 'projects/remote-notes/src/environments/environment.ts';
    const config = remote.esbuild.configurations[target];
    const replacement = config.fileReplacements?.find((file) => file.replace === source);
    const { environment } = require('../' + (replacement?.with ?? source));
    assert.equal(environment.production, mode !== 'development');
    assert.equal('telemetryApiUrl' in environment, false);
    assert.equal(
      environment.notesApiUrl,
      mode === 'development'
        ? 'http://127.0.0.1:4300/api/notes'
        : 'https://ang-mfe-shell-app-remote-notes.vercel.app/api/notes',
    );
  });
}

test('Vercel keeps production settings and the deployed Notes API', () => {
  const { fileReplacements, ...settings } = shell.esbuild.configurations.vercel;
  assert.deepEqual(settings, shell.esbuild.configurations.production);
  for (const [project, script] of [['shell', 'shell'], ['remote-notes', 'remote']]) {
    const { buildCommand } = require(`../projects/${project}/vercel.json`);
    assert.equal(buildCommand, `npm run build:${script}:vercel`);
    assert.equal(scripts[`build:${script}:vercel`], `ng build ${project} --configuration vercel`);
    assert.equal(projects[project].architect.build.defaultConfiguration, 'production');
  }
});
