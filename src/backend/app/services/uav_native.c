/**
 * UAV Route Planning — Native C acceleration.
 *
 * Provides optimized implementations of:
 *   - dist_point_to_segment
 *   - route_length
 *   - compute_covered_set
 *
 * Compile:
 *   macOS:  gcc -O3 -shared -fPIC -o uav_native.dylib uav_native.c -lm
 *   Linux:  gcc -O3 -shared -fPIC -o uav_native.so uav_native.c -lm
 */

#include <math.h>
#include <string.h>

/**
 * Distance from point (px, py) to segment (ax, ay)-(bx, by).
 * Returns the Euclidean distance.
 */
double dist_point_to_segment(
    double px, double py,
    double ax, double ay,
    double bx, double by
) {
    double abx = bx - ax;
    double aby = by - ay;
    double dot_ab = abx * abx + aby * aby;

    double t;
    if (dot_ab < 1e-12) {
        /* Degenerate segment (a == b) */
        double dx = px - ax;
        double dy = py - ay;
        return sqrt(dx * dx + dy * dy);
    }

    t = ((px - ax) * abx + (py - ay) * aby) / dot_ab;
    if (t < 0.0) t = 0.0;
    else if (t > 1.0) t = 1.0;

    double cx = ax + t * abx - px;
    double cy = ay + t * aby - py;
    return sqrt(cx * cx + cy * cy);
}

/**
 * Total route length.
 * route_xy: flat array [x0, y0, x1, y1, ...] with n_points points.
 */
double route_length(const double *route_xy, int n_points) {
    double total = 0.0;
    for (int i = 0; i < n_points - 1; i++) {
        double dx = route_xy[(i + 1) * 2]     - route_xy[i * 2];
        double dy = route_xy[(i + 1) * 2 + 1] - route_xy[i * 2 + 1];
        total += sqrt(dx * dx + dy * dy);
    }
    return total;
}

/**
 * Compute the set of objects covered by the route.
 *
 * route_xy:    flat array [x0, y0, x1, y1, ...] with n_route points
 * objects_xy:  flat array [x0, y0, x1, y1, ...] with n_objects object centers
 * r:           coverage radius (EPS = 1e-6 is added internally)
 * out_covered: output int array of size n_objects (0 = not covered, 1 = covered)
 *
 * Returns: number of covered objects.
 */
int compute_covered_set(
    const double *route_xy, int n_route,
    const double *objects_xy, int n_objects,
    double r,
    int *out_covered
) {
    double r_eps = r + 1e-6;  /* tolerance matching Python EPS */
    double r_eps2 = r_eps * r_eps;  /* squared for fast comparison */
    int count = 0;

    memset(out_covered, 0, (size_t)n_objects * sizeof(int));

    for (int i = 0; i < n_route - 1; i++) {
        double ax = route_xy[i * 2];
        double ay = route_xy[i * 2 + 1];
        double bx = route_xy[(i + 1) * 2];
        double by = route_xy[(i + 1) * 2 + 1];

        double abx = bx - ax;
        double aby = by - ay;
        double dot_ab = abx * abx + aby * aby;

        for (int j = 0; j < n_objects; j++) {
            if (out_covered[j]) continue;  /* already covered — skip */

            double px = objects_xy[j * 2];
            double py = objects_xy[j * 2 + 1];

            double t;
            if (dot_ab < 1e-12) {
                /* Degenerate segment */
                double dx = px - ax;
                double dy = py - ay;
                if (dx * dx + dy * dy <= r_eps2) {
                    out_covered[j] = 1;
                    count++;
                }
                continue;
            }

            t = ((px - ax) * abx + (py - ay) * aby) / dot_ab;
            if (t < 0.0) t = 0.0;
            else if (t > 1.0) t = 1.0;

            double cx = ax + t * abx - px;
            double cy = ay + t * aby - py;

            if (cx * cx + cy * cy <= r_eps2) {
                out_covered[j] = 1;
                count++;
            }
        }
    }
    return count;
}

