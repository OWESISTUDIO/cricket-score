package expo.modules.livestudio

import android.content.Context
import android.opengl.GLES20
import android.opengl.Matrix
import com.pedro.encoder.input.gl.render.filters.BaseFilterRender
import com.pedro.encoder.utils.gl.GlUtil
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Saturation for the camera grade, written against RootEncoder's BaseFilterRender
 * (the documented way to add a filter) with the textbook mix-towards-grey shader.
 *
 * The library's own SaturationFilterRender is NOT used: in 2.8.1 its fragment
 * shader adds a second luminance term on top of the mix (and reads gl_FragColor
 * back, which GLSL ES leaves undefined), so even its "no change" setting visibly
 * brightens and washes the picture. This filter is exact: 1.0 leaves the picture
 * untouched, 0 is greyscale, 2 doubles the colour.
 */
class GradeSaturationFilter : BaseFilterRender() {
  private val squareVertexDataFilter = floatArrayOf(
    // X, Y, Z, U, V
    -1f, -1f, 0f, 0f, 0f, // bottom left
    1f, -1f, 0f, 1f, 0f, // bottom right
    -1f, 1f, 0f, 0f, 1f, // top left
    1f, 1f, 0f, 1f, 1f, // top right
  )

  private var program = -1
  private var aPositionHandle = -1
  private var aTextureHandle = -1
  private var uMVPMatrixHandle = -1
  private var uSTMatrixHandle = -1
  private var uSamplerHandle = -1
  private var uSaturationHandle = -1

  /** Mix factor: 1.0 is the picture as shot. */
  private var saturation = 1.0f

  init {
    squareVertex = ByteBuffer.allocateDirect(squareVertexDataFilter.size * FLOAT_SIZE_BYTES)
      .order(ByteOrder.nativeOrder())
      .asFloatBuffer()
    squareVertex.put(squareVertexDataFilter).position(0)
    Matrix.setIdentityM(MVPMatrix, 0)
    Matrix.setIdentityM(STMatrix, 0)
  }

  override fun initGlFilter(context: Context) {
    program = GlUtil.createProgram(VERTEX_SHADER, FRAGMENT_SHADER)
    aPositionHandle = GLES20.glGetAttribLocation(program, "aPosition")
    aTextureHandle = GLES20.glGetAttribLocation(program, "aTextureCoord")
    uMVPMatrixHandle = GLES20.glGetUniformLocation(program, "uMVPMatrix")
    uSTMatrixHandle = GLES20.glGetUniformLocation(program, "uSTMatrix")
    uSamplerHandle = GLES20.glGetUniformLocation(program, "uSampler")
    uSaturationHandle = GLES20.glGetUniformLocation(program, "uSaturation")
  }

  override fun drawFilter() {
    GLES20.glUseProgram(program)

    squareVertex.position(SQUARE_VERTEX_DATA_POS_OFFSET)
    GLES20.glVertexAttribPointer(
      aPositionHandle, 3, GLES20.GL_FLOAT, false,
      SQUARE_VERTEX_DATA_STRIDE_BYTES, squareVertex,
    )
    GLES20.glEnableVertexAttribArray(aPositionHandle)

    squareVertex.position(SQUARE_VERTEX_DATA_UV_OFFSET)
    GLES20.glVertexAttribPointer(
      aTextureHandle, 2, GLES20.GL_FLOAT, false,
      SQUARE_VERTEX_DATA_STRIDE_BYTES, squareVertex,
    )
    GLES20.glEnableVertexAttribArray(aTextureHandle)

    GLES20.glUniformMatrix4fv(uMVPMatrixHandle, 1, false, MVPMatrix, 0)
    GLES20.glUniformMatrix4fv(uSTMatrixHandle, 1, false, STMatrix, 0)
    GLES20.glUniform1f(uSaturationHandle, saturation)

    GLES20.glUniform1i(uSamplerHandle, 0)
    GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, previousTexId)
  }

  override fun disableResources() {
    GlUtil.disableResources(aTextureHandle, aPositionHandle)
  }

  override fun release() {
    GLES20.glDeleteProgram(program)
  }

  /** 0 = greyscale, 1 = as shot, 2 = double colour. */
  fun setSaturation(value: Float) {
    saturation = value.coerceIn(0f, 2f)
  }

  companion object {
    // The library's simple_vertex shader, verbatim — custom filters supply their own.
    private const val VERTEX_SHADER = """
attribute vec4 aPosition;
attribute vec4 aTextureCoord;
uniform mat4 uMVPMatrix;
uniform mat4 uSTMatrix;
varying vec2 vTextureCoord;
void main() {
  gl_Position = uMVPMatrix * aPosition;
  vTextureCoord = (uSTMatrix * aTextureCoord).xy;
}
"""

    private const val FRAGMENT_SHADER = """
precision mediump float;
uniform sampler2D uSampler;
uniform float uSaturation;
varying vec2 vTextureCoord;
void main() {
  vec4 pixel = texture2D(uSampler, vTextureCoord);
  float grey = dot(pixel.rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(mix(vec3(grey), pixel.rgb, uSaturation), pixel.a);
}
"""
  }
}
