"""The network, its training and its duels; see TRAINING.md."""
import os

# One thread for the number libraries: the work is done on the graphics card and by the engine's own threads, and every thread of theirs
# reserves memory that this PC is short of. It has to be said before they are loaded.
for _name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(_name, "1")
