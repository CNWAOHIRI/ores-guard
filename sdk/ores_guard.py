"""Ores Tech local SDK. One sequential Node subprocess per guard."""
import json, subprocess, pathlib, os, threading

class Guard:
    def __init__(self, **options):
        self.lock = threading.Lock()
        env = dict(os.environ)
        for k in ('NODE_PATH','NODE_OPTIONS'):
            env.pop(k,None)
        self.p = subprocess.Popen(['node',str(pathlib.Path(__file__).with_name('bridge.mjs'))],
            stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8',env=env)
        try:
            if self._exchange(options) != 'ready':
                raise RuntimeError('Guard startup failed')
        except BaseException:
            self.p.kill()
            self.p.wait()
            raise

    def _exchange(self, obj):
        self.p.stdin.write(json.dumps(obj,allow_nan=False)+'\n')
        self.p.stdin.flush()
        reply = json.loads(self.p.stdout.readline())
        if reply == 'invalid':
            raise ValueError('Invalid Guard request or callback result')
        return reply

    def run(self, request, execute):
        if not isinstance(request,dict):
            raise TypeError('Expected request dictionary')
        with self.lock:
            reply = self._exchange(request)
            if reply != 'execute':
                return reply
            try:
                result = execute()
                json.dumps(result,allow_nan=False)
            except BaseException:
                try:
                    self._exchange(None)
                except ValueError:
                    pass
                raise
            return self._exchange(result)

    def report(self):
        with self.lock:
            return self._exchange('report')

    def __enter__(self):
        return self

    def __exit__(self,*args):
        self.close()

    def close(self):
        if self.p.poll() is None:
            self.p.stdin.write('"close"\n')
            self.p.stdin.close()
            self.p.wait(timeout=10)
        self.p.stdout.close()
