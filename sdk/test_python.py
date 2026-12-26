from ores_guard import Guard
x=dict(scope='a',action='lookup',state='1',maxMicros=7,cacheable=True)
def read():
    return dict(ok=True,verified=True,costMicros=4,value=42)
with Guard(mode='enforce') as g:
    assert g.run(x,read)['status']=='executed'
    assert g.run(x,lambda:1/0)['status']=='reused'
    try:
        g.run(dict(x,state='2'),lambda:1/0)
    except ZeroDivisionError:
        pass
    assert g.report()['spent']==11
    assert g.run(dict(x,scope='b'),read)['status']=='executed'
with Guard() as g:
    assert all(g.run(x,read)['status']=='executed' for _ in range(2))
print('PASS Python bridge, isolation, cache, failure recovery and shadow')
