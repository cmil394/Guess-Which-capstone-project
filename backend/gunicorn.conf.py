worker_class = "geventwebsocket.gunicorn.workers.GeventWebSocketWorker"  # or "eventlet"
workers = 2                       # >=2 avoids single-worker starvation
bind = "0.0.0.0:5000"

timeout = 5                       # hard limit for request handling
graceful_timeout = 5              # don't linger
keepalive = 5

loglevel = "debug"
accesslog = "-"                   # stdout
access_log_format = '%(t)s pid=%(p)s %(h)s "%(r)s" %(s)s bytes=%(b)s total=%(L)s'

# When a worker hits timeout, Gunicorn sends SIGABRT and calls this hook.
def worker_abort(worker):
    import sys, faulthandler, os
    worker.log.warning("=== worker_abort: dumping stacks (pid=%s) ===", os.getpid())
    # Dump Python stacks for all threads
    faulthandler.dump_traceback(file=sys.stderr, all_threads=True)
    # If using gevent, also dump greenlets:
    try:
        from gevent import util as gutil # type: ignore
        worker.log.warning("=== gevent run info ===\n%s", gutil.format_run_info())
    except Exception as e:
        worker.log.warning("gevent run info unavailable: %s", e)