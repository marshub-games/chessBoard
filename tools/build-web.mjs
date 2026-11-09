import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolsDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(toolsDirectory, '..');
const editor = 'C:\\ProgramData\\cocos\\editors\\Creator\\3.8.8\\CocosCreator.exe';
const config = resolve(projectRoot, 'build-config', 'web-mobile.json');

const child = spawn(editor, ['--project', projectRoot, '--build', `configPath=${config}`], {
    cwd: projectRoot,
    stdio: 'inherit',
    windowsHide: true,
});

child.once('error', error => {
    console.error(error);
    process.exitCode = 1;
});
child.once('exit', code => {
    process.exitCode = code ?? 1;
});
